/** Read-only model-menu fallback when the Host cannot run Agent Teams. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent-team/types'
import type { SessionProjectionMap } from '@deepseek-ai/dsh-api-session-controller/client'
import {
  TeamModePane, TeamModeToggle, type TeamModePaneProps, type TeamModeToggleProps,
} from '@deepseek-ai/dsh-client-ui-agent-team/src/client/TeamModeToggle.tsx'
import type {} from '@deepseek-ai/dsh-client-ui-agent-team/client'

const reasons = {
  en: 'Agent Teams are unavailable on this deployment.',
  zh: '当前部署不支持智能体团队。',
  ja: 'この環境ではエージェントチームを利用できません。',
  es: 'Los equipos de agentes no están disponibles en este entorno.',
  fr: 'Les équipes d’agents ne sont pas disponibles dans cet environnement.',
  de: 'Agententeams sind in dieser Umgebung nicht verfügbar.',
  ru: 'Команды агентов недоступны в этом окружении.',
  pt: 'As equipes de agentes não estão disponíveis neste ambiente.',
}

type ProjectionKey = Extract<keyof SessionProjectionMap, string>
const unavailable: Partial<SessionProjectionMap> = { agentTeam: { enabled: false, tasks: [] } }

function withUnavailableProjection(useProjection: TeamModeToggleProps['useProjection']): TeamModeToggleProps['useProjection'] {
  function useDisplayProjection<K extends ProjectionKey>(key: K): SessionProjectionMap[K] | undefined
  function useDisplayProjection<K extends ProjectionKey, S>(key: K, select: (value: SessionProjectionMap[K] | undefined) => S): S
  function useDisplayProjection<K extends ProjectionKey, S>(key: K, select?: (value: SessionProjectionMap[K] | undefined) => S) {
    const value = useProjection(key) ?? unavailable[key]
    return select ? select(value) : value
  }
  return useDisplayProjection
}

function UnavailableTeamModeSummary(props: TeamModeToggleProps) {
  return <TeamModeToggle {...props} useProjection={withUnavailableProjection(props.useProjection)} />
}

type AvailabilityPaneProps = Omit<TeamModePaneProps, 'selectTeamMode' | 'requestDisableConfirmation'> & {
  unavailableReason(): string
}

function UnavailableTeamModePane(props: AvailabilityPaneProps) {
  // Supply the disabled display value only to this control. The Session's real
  // projections (including its model and subagent identity) remain authoritative.
  return <TeamModePane {...props} locked useProjection={withUnavailableProjection(props.useProjection)}
    t={(key, params) => key === 'mode.description' ? `${props.t(key, params)} ${props.unavailableReason()}` : props.t(key, params)}
    selectTeamMode={async () => props.unavailableReason()}
    requestDisableConfirmation={() => props.reportFailure(props.unavailableReason())} />
}

export function registerTeamModeAvailability(ctx: Context): void {
  const unavailableReason = () => {
    const locale = ctx.locale.getSnapshot().active as keyof typeof reasons
    return reasons[locale] ?? reasons.en
  }
  ctx.slots.inject('conversation.input.model.options', () => ctx.slots.register({
    name: 'conversation.input.model.options', id: 'agent-team', locale: 'agent-team',
    // Same cell as the official priority-0 control. A capable Host wins
    // automatically when its real remote.agentTeams service activates.
    priority: 1,
  }, UnavailableTeamModeSummary))
  ctx.slots.inject('conversation.input.model.pane', () => ctx.slots.register({
    name: 'conversation.input.model.pane', key: 'agent-team', locale: 'agent-team',
    priority: 1,
    inject: () => ({ unavailableReason }),
  }, UnavailableTeamModePane))
}
