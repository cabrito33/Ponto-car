import {requireAdmin} from '@/lib/supabase/admin';
import {pageOf,date,uuid,changes,type Params} from '@/lib/admin-ui';
import {Pagination} from '../../Pagination';
export default async function Activity({searchParams}:{searchParams:Promise<Params>}) {
 const db=await requireAdmin(), p=await searchParams,page=pageOf(p.pagina);
 let q=db.from('vehicle_activity').select('*',{count:'exact'}).order('occurred_at',{ascending:false}).order('id');
 if(p.operacao&&Object.keys(changes).includes(p.operacao))q=q.eq('operation',p.operacao);
 if(p.viatura&&uuid.test(p.viatura))q=q.eq('vehicle_id',p.viatura);
 const {data,error,count}=await q.range((page-1)*20,page*20-1);if(error)throw Error();
 return <><h1>Atividade</h1><form className="admin-grid"><label>Operação<select name="operacao" defaultValue={p.operacao}><option value="">Todas</option>{Object.entries(changes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Identificador da viatura<input name="viatura" defaultValue={p.viatura} pattern={uuid.source}/></label><button>Filtrar</button></form>{data.map(a=><details className="admin-card my-2" key={a.id}><summary>{date(a.occurred_at)} · {changes[a.operation as keyof typeof changes]} · {String((a.following as Record<string,unknown> ?? a.previous as Record<string,unknown>)?.marca ?? '')}</summary><p>Viatura {a.vehicle_id}</p>{Object.keys({...Object(a.previous),...Object(a.following)}).filter(k=>Object(a.previous)[k]!==Object(a.following)[k]).map(k=><p key={k}>{k} · {String(Object(a.previous)[k]??'—')} → {String(Object(a.following)[k]??'—')}</p>)}</details>)}{!data.length&&<p>Sem alterações para estes filtros.</p>}<Pagination params={p} page={page} total={count??0}/></>
}
