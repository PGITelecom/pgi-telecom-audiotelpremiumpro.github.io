// A quiet or incomplete observation is not evidence of network recovery.
// Preserve the existing incident thresholds; require a fresh completed bucket
// and adequate observations before the scanner can close an incident.
const THRESHOLDS=Object.freeze({
 connection_low:{denominator:"calls_total",numerator:"calls_connected",minimum:20,threshold:75,direction:"min"},
 network_degraded:{denominator:"quality_samples",numerator:"network_affected_calls",minimum:10,threshold:15,direction:"max"},
 pdd_high:{denominator:"pdd_samples",numerator:"high_pdd_calls",minimum:10,threshold:15,direction:"max"},
 sip_5xx_high:{denominator:"calls_total",numerator:"sip_5xx_calls",minimum:20,threshold:10,direction:"max"}
});
function count(v){if(typeof v==="string"&&/^\d+$/.test(v))v=Number(v);return Number.isSafeInteger(v)&&v>=0?v:null;}
function instant(v){if(!(v instanceof Date)&&typeof v!=="string")return NaN;return new Date(v).getTime();}
export function canResolveVoiceIncident(type,row,lastDetectedAt,now=new Date()){
 const t=THRESHOLDS[type];
 if(!t||!row)return false;
 const d=count(row[t.denominator]),n=count(row[t.numerator]);
 if(d===null||n===null||d<t.minimum||n>d)return false;
 const bucket=instant(row.latest_completed_bucket),last=instant(lastDetectedAt),current=instant(now);
 if(![bucket,last,current].every(Number.isFinite)||bucket<=last||bucket+3600000>current)return false;
 const ratio=n*100/d;
 return t.direction==="min"?ratio>=t.threshold:ratio<t.threshold;
}
