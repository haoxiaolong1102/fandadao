import { Account, InstallDialog } from './Access'
import { deviceOnly } from '../platform'
import { CalendarDays, MapPin, UsersRound } from 'lucide-react'
import { dateLabel } from '../../shared/domain'
import type { Dinner } from '../useDinner'
import { Modal, SmallLoader } from './bits'
import { Back, Companion, CreateDialog, Intro, Primary, Settings } from './Forms'
import { ChatDialog, DisbandDialog, InviteDialog, MemberInfo, MembersDialog } from './Community'
import {
  Analysis,
  Ballots,
  DataDialog,
  Details,
  FavoriteDetail,
  NewRestaurant,
  ReviewDialog,
} from './Dining'
export { JoinPage } from './Forms'

export function Dialogs({ d }: { d: Dinner }) {
  const { panel, room, selected, selectedMember: m } = d
  if (!panel) return null
  if (
    !selected &&
    (['detail', 'final', 'confirm', 'info'].includes(panel) || (panel === 'review' && !room.final))
  )
    return (
      <Modal title="餐厅信息" onClose={d.close}>
        {d.loading ? (
          <div className="waiting">
            <SmallLoader />
            正在计算行程
          </div>
        ) : (
          <button className="btn outline" onClick={() => d.requestPlan()}>
            重新获取餐厅
          </button>
        )}
      </Modal>
    )
  switch (panel) {
    case 'account':
      return <Account d={d} />
    case 'install':
      return <InstallDialog d={d} />
    case 'profile':
    case 'time':
    case 'edit':
    case 'budget':
    case 'cuisine':
    case 'mode':
    case 'start':
    case 'city':
      return <Settings key={panel} d={d} kind={panel} />
    case 'companion':
      return <Companion d={d} />
    case 'create':
      return <CreateDialog d={d} />
    case 'members':
      return <MembersDialog d={d} />
    case 'memberInfo':
      return <MemberInfo d={d} />
    case 'invite':
      return deviceOnly ? <Companion d={d} /> : <InviteDialog d={d} />
    case 'chat':
      return <ChatDialog d={d} />
    case 'data':
    case 'weather':
      return <DataDialog d={d} weatherOnly={panel === 'weather'} />
    case 'info':
      return selected ? <Analysis d={d} c={selected} /> : <DataDialog d={d} />
    case 'detail':
    case 'final':
      return selected ? <Details d={d} c={selected} finalPage={panel === 'final'} /> : <DataDialog d={d} />
    case 'favoriteInfo':
      return d.selectedFav ? <FavoriteDetail d={d} r={d.selectedFav} /> : null
    case 'review': {
      const r = selected?.restaurant ?? room.final
      return r ? <ReviewDialog key={r.id} d={d} r={r} /> : null
    }
    case 'newFood':
      return <NewRestaurant d={d} />
    case 'ballots':
      return <Ballots d={d} />
    case 'refreshInvite':
      return (
        <Modal
          title="更换邀请链接？"
          onClose={d.close}
          footer={
            <>
              <button className="btn ghost" onClick={() => d.show('invite')}>
                取消
              </button>
              <Primary
                busy={d.busy}
                onClick={() => d.act({ type: 'rotate' }, 'invite', '已生成新的邀请链接')}
              >
                确认更换
              </Primary>
            </>
          }
        >
          <Intro>旧链接和二维码会立即失效。已经加入的饭友可以继续参与。</Intro>
        </Modal>
      )
    case 'confirm':
      return selected ? (
        <Modal
          title="确定这家餐厅？"
          onClose={d.close}
          back={<Back onClick={() => d.show('detail')} />}
          footer={
            <>
              <button className="btn ghost" onClick={d.close}>
                再想想
              </button>
              <Primary
                busy={d.busy}
                onClick={() =>
                  d.act(
                    { type: 'final', restaurantId: selected.restaurant.id },
                    'final',
                    deviceOnly ? '已保存定店安排' : '已定店，饭局安排已同步',
                  )
                }
              >
                确认定店
              </Primary>
            </>
          }
        >
          <div className="confirm-itinerary">
            <h3>{selected.restaurant.name}</h3>
            <span>
              <CalendarDays size={17} />
              {dateLabel(room.date)} {room.time}
            </span>
            <span>
              <MapPin size={17} />
              {room.city} · {selected.restaurant.area} {selected.restaurant.address}
            </span>
            <span>
              <UsersRound size={17} />
              {room.members.length} 位饭友 · {room.votes[selected.restaurant.id]?.length ?? 0} 票
            </span>
          </div>
          <Intro>确认后将暂停投票，并在群聊里同步见面时间和地点。仍需自行联系餐厅订座。</Intro>
        </Modal>
      ) : null
    case 'reopen':
      return (
        <Modal
          title="重新开放投票？"
          onClose={d.close}
          footer={
            <>
              <button className="btn ghost" onClick={d.close}>
                取消
              </button>
              <Primary busy={d.busy} onClick={() => d.act({ type: 'reopen' }, null, '已重新开放投票')}>
                确认重新开放
              </Primary>
            </>
          }
        >
          <Intro>将取消当前定店结果，保留饭友们之前的投票和评价。</Intro>
        </Modal>
      )
    case 'disband':
      return <DisbandDialog key={room.id} d={d} />
    case 'leave':
      return (
        <Modal
          title="退出饭局？"
          onClose={d.close}
          footer={
            <>
              <button className="btn ghost" onClick={d.close}>
                取消
              </button>
              <Primary busy={d.busy} onClick={() => d.act({ type: 'leave' }, null, '已退出饭局')}>
                退出
              </Primary>
            </>
          }
        >
          <Intro>退出后其他饭友不再能看到你的出发点，你的投票也会撤回。已发送的聊天和评价会保留。</Intro>
        </Modal>
      )
    case 'remove':
      return (
        <Modal
          title={'移除' + m.name + '？'}
          onClose={d.close}
          footer={
            <>
              <button className="btn ghost" onClick={() => d.show('members')}>
                取消
              </button>
              <Primary
                busy={d.busy}
                onClick={() => d.act({ type: 'remove', memberId: m.id }, 'members', '已移除该成员')}
              >
                移除
              </Primary>
            </>
          }
        >
          <Intro>
            移除后将按剩余成员重新计算路程，被移除成员的投票会一并撤回。
            {m.sample ? '' : '当前邀请链接也将失效。'}
          </Intro>
        </Modal>
      )
  }
}
