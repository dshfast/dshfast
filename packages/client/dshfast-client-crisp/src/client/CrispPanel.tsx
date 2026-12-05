import {useEffect} from 'react';
import {Button} from '@deepseek-ai/dsh-client-ui-primitives';
import type {InjectFace,PropsRuntime} from '@deepseek-ai/dsh-client-ui-slots';
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client';
import {translator,type Language} from '@dshfast/client-saas-ui/locales';
import type {PanelStore} from '@dshfast/client-saas-ui/transport';
import fieldCss from '@deepseek-ai/dsh-client-ui-primitives/src/client/settings-form/fields.module.css';
import type {CrispStatus} from './definition.ts';
import {descriptions} from './copy.ts';
interface Face{hooks:{status:Pick<PanelStore,'getSnapshot'|'subscribe'>;language:{getSnapshot:()=>{active:string};subscribe:(listener:()=>void)=>()=>void}};ensure:()=>void;reload:()=>void}
export function CrispPanel(props:PropsRuntime<'plugins.bundle.config'>&InjectFace<Face>){const language=props.useLanguage(value=>value.active),t=translator(language),state=props.useStatus(value=>value);
  useEffect(()=>{if(props.view==='page')props.ensure();},[props.view,props.ensure]);
  if(props.view==='summary')return descriptions[language as Language]??descriptions.en;
  const status=state.data as CrispStatus|undefined,ready=state.status==='ready'&&status?.enabled===true&&!!status.websiteId,loading=state.status==='idle'||state.status==='loading';
  const open = () => {
    if (!ready || !status?.websiteId) return;
    const destination = new URL('https://go.crisp.chat/chat/embed/');
    destination.searchParams.set('website_id', status.websiteId);
    window.open(destination.href, '_blank', 'noopener,noreferrer');
  };
  return <div data-crisp-panel data-state={state.status}><div className={fieldCss.field}><div className={fieldCss.head}><span className={fieldCss.label}>{t(loading?'loading':state.status==='error'?'failed':ready?'ready':'unavailable')}</span><Button size="sm" variant="outline" disabled={loading} onClick={props.reload}>{t('refresh')}</Button></div></div>
    <div className={fieldCss.field}><div className={fieldCss.head}><Button size="sm" variant="primary" disabled={!ready} onClick={open}>{t('openSupport')}</Button></div></div></div>;
}
