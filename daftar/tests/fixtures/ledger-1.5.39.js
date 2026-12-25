/* UCHIHA Debt Store v1.5.39 — reject excess payments; never create an advance credit. */
(function(root){
'use strict';
const currencies=['USD','TRY'];
const blank=()=>({USD:0,TRY:0});
function compareEntries(a,b){
  const time=e=>new Date(e.createdAt||e.date||0).getTime()||0;
  const difference=time(a)-time(b);
  if(difference)return difference;
  const paymentDifference=Number(a.type==='payment')-Number(b.type==='payment');
  if(paymentDifference)return paymentDifference;
  const identity=e=>String(e.syncKey||e.cloudId||e.remoteId||e.id||'');
  return identity(a).localeCompare(identity(b));
}
function cents(value){
  const n=Number(String(value??'').replace(/,/g,''));
  return Number.isFinite(n)?Math.round((n+Number.EPSILON)*100):0;
}
function paymentStatus(balance,entry){
  if(entry.paymentStatusV195==='pending')return 'pending';
  if(entry.paymentStatusV195==='rejected')return 'rejected';
  const amount=cents(entry.originalAmount);
  return amount>0&&amount<=cents(balance[entry.originalCurrency])?'accepted':'rejected';
}
function advance(balance,entry){
  const cur=entry.originalCurrency;
  if(!currencies.includes(cur))return balance;
  const amount=cents(entry.originalAmount);
  if(['purchase','opening'].includes(entry.type)&&amount>=0)balance[cur]=(cents(balance[cur])+amount)/100;
  else if(entry.type==='payment'&&paymentStatus(balance,entry)==='accepted')balance[cur]=(cents(balance[cur])-amount)/100;
  return balance;
}
function summarize(rows){
  const due=blank(),purchases=blank(),payments=blank(),recordedPayments=blank(),rejectedTotals=blank();
  const invalidPayments=[],pendingPayments=[],acceptedPaymentIds=[];
  for(const entry of rows||[]){
    const cur=entry.originalCurrency;
    if(!currencies.includes(cur))continue;
    const amount=cents(entry.originalAmount);
    if(['purchase','opening'].includes(entry.type)&&amount>=0)purchases[cur]=(cents(purchases[cur])+amount)/100;
    else if(entry.type==='payment'){
      recordedPayments[cur]=(cents(recordedPayments[cur])+amount)/100;
      const status=paymentStatus(due,entry);
      if(status==='accepted'){
        payments[cur]=(cents(payments[cur])+amount)/100;acceptedPaymentIds.push(entry.id);
      }else if(status==='pending')pendingPayments.push({entry,available:due[cur]});
      else{
        rejectedTotals[cur]=(cents(rejectedTotals[cur])+amount)/100;
        invalidPayments.push({entry,available:due[cur],excess:Math.max(0,amount-cents(due[cur]))/100,reason:entry.paymentRejectionReasonV195||'PAYMENT_EXCEEDS_DEBT'});
      }
    }
    advance(due,entry);
  }
  return {signed:{...due},due,credit:blank(),purchases,payments,recordedPayments,rejectedTotals,invalidPayments,pendingPayments,acceptedPaymentIds,excessPayments:invalidPayments};
}
root.DebtLedgerBalanceV194={version:'1.5.39',advance,summarize,compareEntries,paymentStatus};
})(typeof window!=='undefined'?window:globalThis);
