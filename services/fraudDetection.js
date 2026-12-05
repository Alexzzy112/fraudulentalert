const mongoose=require('mongoose');const {FraudRule,Transaction}=require('../models');
const {classify,scoreRules}=require('./riskScoring');
const defaults=[
 {name:'large_amount',description:'Amount exceeds configured high-value threshold',points:30,enabled:true,config:{threshold:5000}},
 {name:'rapid_transactions',description:'Multiple transfers in a short time window',points:25,enabled:true,config:{count:3,minutes:10}},
 {name:'unfamiliar_device',description:'Device has not appeared in recent account activity',points:20,enabled:true,config:{}},
 {name:'unusual_location',description:'Location differs from recent account activity',points:15,enabled:true,config:{}},
 {name:'abnormal_behavior',description:'Amount is unusually high relative to recent activity',points:10,enabled:true,config:{multiplier:3}},
 {name:'daily_limit',description:'Daily transfer total exceeds configured limit',points:30,enabled:true,config:{limit:10000}},
 {name:'failed_attempts',description:'Repeated insufficient-balance transfer attempts',points:30,enabled:true,config:{count:3,minutes:15}}
];
async function ensureRules(){for(const rule of defaults)await FraudRule.updateOne({name:rule.name},{$setOnInsert:rule},{upsert:true});}
async function evaluate({sender,amount,deviceId,location}){await ensureRules();const rules=await FraudRule.find({enabled:true});const since=new Date(Date.now()-24*60*60*1000);const [recent,dailyTotals]=await Promise.all([Transaction.find({sender,status:{$in:['successful','pending','flagged','rejected']},createdAt:{$gte:since}}).sort({createdAt:-1}).limit(1000).lean(),Transaction.aggregate([{$match:{sender:new mongoose.Types.ObjectId(String(sender)),createdAt:{$gte:since}}},{$group:{_id:null,total:{$sum:'$amount'}}}])]);const triggered=[];const add=(name,reason)=>{const r=rules.find(x=>x.name===name);if(r)triggered.push({name:r.name,points:r.points,reason});};
const large=rules.find(x=>x.name==='large_amount');if(large&&amount>=Number(large.config.threshold||5000))add('large_amount',`Amount is at least ${large.config.threshold||5000}.`);
const rapid=rules.find(x=>x.name==='rapid_transactions');if(rapid){const window=Date.now()-Number(rapid.config.minutes||10)*60000;const count=recent.filter(t=>t.createdAt.getTime()>=window).length;if(count>=Number(rapid.config.count||3)-1)add('rapid_transactions',`At least ${rapid.config.count||3} transfers in ${rapid.config.minutes||10} minutes.`);}
if(deviceId&&deviceId!=='unknown'&&recent.length&&!recent.some(t=>t.deviceId===deviceId))add('unfamiliar_device','Device identifier is new for this account.');
if(location&&location!=='Unknown'&&recent.length&&!recent.some(t=>t.location===location))add('unusual_location','Location differs from recent account activity.');
const abnormal=rules.find(x=>x.name==='abnormal_behavior');const amounts=recent.map(t=>t.amount).filter(x=>x>0);if(abnormal&&amounts.length>=3){const avg=amounts.reduce((a,b)=>a+b,0)/amounts.length;if(amount>=avg*Number(abnormal.config.multiplier||3))add('abnormal_behavior','Amount is substantially above the recent average.');}
const daily=rules.find(x=>x.name==='daily_limit');if(daily){const total=(dailyTotals[0]?.total||0)+amount;if(total>Number(daily.config.limit||10000))add('daily_limit',`Daily total would exceed ${daily.config.limit||10000}.`);}
const failed=rules.find(x=>x.name==='failed_attempts');if(failed){const window=Date.now()-Number(failed.config.minutes||15)*60000;const count=recent.filter(t=>t.status==='rejected'&&t.createdAt.getTime()>=window).length;if(count>=Number(failed.config.count||3)-1)add('failed_attempts',`At least ${failed.config.count||3} insufficient-balance transfer attempts in ${failed.config.minutes||15} minutes.`);}
const score=scoreRules(triggered);return{score,level:classify(score),triggered};}
module.exports={evaluate,ensureRules};
