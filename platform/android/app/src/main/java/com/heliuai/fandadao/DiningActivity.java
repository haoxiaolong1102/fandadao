package com.heliuai.fandadao;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/** All executable UI is packaged locally. Untrusted URLs never enter this WebView. */
public final class DiningActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String HOME = ORIGIN + "/index.html";
    private static final int LOCATION_CODE = 22;
    private GeolocationPermissions.Callback pending;
    private String pendingOrigin;
    private long lastDeniedAt=-3000;
    private AlertDialog locationHelp;
    private boolean retryWhileBlocked;
    private WebView web;
    private static final int NIGHT = Color.rgb(11,14,20);

    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout content = new FrameLayout(this);
        content.setBackgroundColor(NIGHT);
        web = new WebView(this);
        web.setBackgroundColor(NIGHT);
        content.addView(web,new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(content);
        if (Build.VERSION.SDK_INT>=30) {
            getWindow().setDecorFitsSystemWindows(false);
            content.setOnApplyWindowInsetsListener((view,insets)->{
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() |
                  WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(i.left,i.top,i.right,i.bottom);
                return WindowInsets.CONSUMED;
            });
            content.requestApplyInsets();
        }
        if (Build.VERSION.SDK_INT>=33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSafeBrowsingEnabled(true);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri=request.getUrl();
                if (!request.isForMainFrame()) return true;
                if (isInternal(uri)) return false;
                if ("https".equals(uri.getScheme()) && uri.getUserInfo()==null && uri.getPort()==-1 &&
                    Arrays.asList("heliuai.com","uri.amap.com","www.openstreetmap.org","openmaptiles.org","open-meteo.com",
                         "download.geofabrik.de","openfreemap.org").contains(uri.getHost())) {
                    try {startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));}
                    catch(ActivityNotFoundException e){Toast.makeText(DiningActivity.this,"请安装可打开此链接的浏览器",Toast.LENGTH_LONG).show();}
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest request) {
                Uri uri=request.getUrl();
                if ("GET".equals(request.getMethod()) && isInternal(uri)) return localAsset(uri);
                if ("https://heliuai.com/fandadao/health.json".equals(uri.toString()) &&
                    !request.isForMainFrame() && "GET".equals(request.getMethod())) return null;
                return empty();
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback cb) {
                if (!(ORIGIN.equals(origin)|| (ORIGIN+"/").equals(origin)) || pending!=null || isFinishing()) {
                    cb.invoke(origin,false,false);return;
                }
                pending=cb;
                pendingOrigin=origin;
                if (hasPositionPermission()) respond(true);
                else if (android.os.SystemClock.elapsedRealtime()-lastDeniedAt < 2200) respond(false);
                else {
                    // "Ask every time" and "Don't ask again" can both suppress the rationale.
                    // Always give Android a chance to ask after the permission has been reset.
                    retryWhileBlocked=lastDeniedAt>=0 &&
                        !shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_COARSE_LOCATION);
                    requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION}, LOCATION_CODE);
                }
            }
            @Override public void onGeolocationPermissionsHidePrompt(){respond(false);}
        });
        web.loadUrl(HOME);
    }
    // The system may suppress subsequent prompts. Offer settings only on an explicit retry.
    private void showLocationHelp(){
        if (isFinishing() || isDestroyed() || (locationHelp!=null && locationHelp.isShowing())) return;
        locationHelp = new AlertDialog.Builder(this,android.R.style.Theme_Material_Dialog_Alert)
            .setTitle("要重新开启定位吗？")
            .setMessage("在系统设置中选择「权限 → 位置」，允许后返回饭搭岛，再点一次「使用手机定位」。也可以直接搜索地标或在地图上选点。")
            .setNegativeButton("手动选点",null)
            .setPositiveButton("打开设置",(dialog,which)->{
                try {
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package",getPackageName(),null)));
                } catch(ActivityNotFoundException e){
                    Toast.makeText(this,"请在系统设置中找到饭搭岛，检查位置权限",Toast.LENGTH_LONG).show();
                }
            }).show();
    }
    private boolean hasPositionPermission(){
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED ||
               checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
    }
    private void respond(boolean allow){
        GeolocationPermissions.Callback callback=pending;
        String origin=pendingOrigin;
        pending=null;pendingOrigin=null;
        if(callback!=null) callback.invoke(origin,allow,false);
    }
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==LOCATION_CODE) {
            boolean allowed=hasPositionPermission();
            lastDeniedAt=allowed ? -3000 : android.os.SystemClock.elapsedRealtime();
            boolean help=retryWhileBlocked && !allowed && pending!=null &&
                !shouldShowRequestPermissionRationale(Manifest.permission.ACCESS_COARSE_LOCATION);
            retryWhileBlocked=false;
            respond(allowed);
            if(help) showLocationHelp();
        }
    }
    private static boolean isInternal(Uri uri){
        return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getAuthority());
    }
    private static WebResourceResponse empty(){
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",new HashMap<>(),new ByteArrayInputStream(new byte[0]));
    }
    private WebResourceResponse localAsset(Uri uri) {
        String path=uri.getPath();
        if (path==null || "/".equals(path)) path="/index.html";
        if (path.contains("..") || !path.matches("/[a-zA-Z0-9_./-]+")) return empty();
        String mime=path.endsWith(".txt")?"text/plain":path.endsWith(".html")?"text/html":path.endsWith(".js")?"text/javascript":
            path.endsWith(".css")?"text/css":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".webp")?"image/webp":
            path.endsWith(".png")?"image/png":path.endsWith(".json.gz")?"application/gzip":
            path.endsWith(".webmanifest")?"application/manifest+json":"application/octet-stream";
        Map<String,String> headers=new HashMap<>();
        headers.put("Cache-Control","no-store");
        headers.put("X-Content-Type-Options","nosniff");
        headers.put("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; base-uri 'none'; object-src 'none'; img-src 'self' blob: data:; connect-src 'self' https://heliuai.com/fandadao/health.json; form-action 'self'; frame-ancestors 'none'");
        try{
            InputStream stream=getAssets().open("www"+path);
            return new WebResourceResponse(mime,mime.startsWith("text/")?"UTF-8":null,200,"OK",headers,stream);
        }catch(IOException e){return empty();}
    }
    private void back(){
        if(web==null){finish();return;}
        web.evaluateJavascript("(function(){var el=document.querySelector('[role=dialog] button.close');if(el){el.click();return true}return false})()",
           result->{if(!"true".equals(result)) moveTaskToBack(true);});
    }
    @Override @SuppressWarnings("deprecation") public void onBackPressed(){back();}
    @Override protected void onPause(){super.onPause();web.onPause();}
    @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();}
    @Override protected void onDestroy(){
        respond(false);
        if(locationHelp!=null) locationHelp.dismiss();
        if(web!=null){((ViewGroup)web.getParent()).removeView(web);web.destroy();web=null;}
        super.onDestroy();
    }
}
