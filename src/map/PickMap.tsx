import { useState, useEffect, useRef, type PointerEvent } from 'react'
import { MapPin, Plus, Minus, Check } from 'lucide-react'
import type { MapData, Place } from '../../shared/domain'
import { cityByName } from '../../shared/cities'
import { distance } from '../../shared/geo'
import { loadMap, paint, inverted, longitude, type View } from './render'

export function PickMap({
  city,
  initial,
  onSelect,
}: {
  city: string
  initial: Place
  onSelect: (p: Place) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [v, setV] = useState<View>({ ...initial, scale: 54, w: 380, h: 222 })
  const [data, setData] = useState<MapData>()
  const drag = useRef<{ view: View; startX: number; startY: number } | undefined>(undefined)
  const [label, setLabel] = useState('')
  useEffect(() => {
    const el = ref.current!
    const observer = new ResizeObserver(([e]) =>
      setV((s) => ({ ...s, w: e.contentRect.width, h: e.contentRect.height })),
    )
    observer.observe(el)
    loadMap(city)
      .then(setData)
      .catch(() => undefined)
    return () => observer.disconnect()
  }, [city])
  useEffect(() => {
    if (!data) return
    const id = requestAnimationFrame(() => {
      if (ref.current) paint(ref.current, city, data, v, false, [], false)
    })
    return () => cancelAnimationFrame(id)
  }, [city, data, v])
  function dragTo(e: PointerEvent<HTMLCanvasElement>) {
    const start = drag.current
    if (!start) return
    const win = start.view
    setV({
      ...win,
      lng: win.lng - (e.clientX - start.startX) / (win.scale * longitude(win.lat)),
      lat: win.lat + (e.clientY - start.startY) / (win.scale * 111.2),
    })
  }
  const nearest = cityByName(city).places.reduce((best, next) =>
    distance(v, next) < distance(v, best) ? next : best,
  )
  const name = label.trim() || (distance(nearest, v) < 1.6 ? nearest.name + '附近' : '地图选点')
  return (
    <div className="pick-map-block">
      <div className="pick-map">
        <canvas
          ref={ref}
          aria-label="拖动地图移动出发点"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { view: v, startX: e.clientX, startY: e.clientY }
          }}
          onPointerMove={dragTo}
          onPointerUp={(e) => {
            const s = drag.current
            if (s && Math.hypot(s.startX - e.clientX, s.startY - e.clientY) < 4) {
              const rect = e.currentTarget.getBoundingClientRect()
              setV({ ...v, ...inverted({ x: e.clientX - rect.left, y: e.clientY - rect.top }, v) })
            }
            drag.current = undefined
          }}
          onPointerCancel={() => {
            drag.current = undefined
          }}
        />
        <MapPin className="picked-pin" size={33} fill="#dcfa75" color="#141a21" />
        <div className="picker-controls">
          <button
            type="button"
            aria-label="放大选点地图"
            onClick={() => setV({ ...v, scale: Math.min(380, v.scale * 1.5) })}
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            aria-label="缩小选点地图"
            onClick={() => setV({ ...v, scale: Math.max(19, v.scale / 1.5) })}
          >
            <Minus size={16} />
          </button>
        </div>
        <div className="map-credit">
          <a href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">
            © OpenStreetMap
          </a>
          {city !== '上海' && (
            <a href="https://openmaptiles.org/" rel="noreferrer" target="_blank">
              © OpenMapTiles
            </a>
          )}
        </div>
      </div>
      <p className="hint">拖动地图或点击位置，把图钉移到想选的地点。</p>
      <div className="inline">
        <input
          aria-label="地点备注"
          className="input"
          maxLength={26}
          value={label}
          placeholder={name}
          onChange={(e) => setLabel(e.target.value)}
        />
        <button
          className="btn outline"
          type="button"
          onClick={() => onSelect({ lng: Number(v.lng.toFixed(5)), lat: Number(v.lat.toFixed(5)), name })}
        >
          <Check size={16} />
          选这里
        </button>
      </div>
    </div>
  )
}
