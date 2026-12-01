// Gmail API transport. No OAuth credentials or email contents are logged.
const encoder = new TextEncoder();
const base64 = value => {
  const bytes = encoder.encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};
const base64url = value => base64(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const address = value => typeof value === 'string' && /^[A-Za-z0-9.!#$%&'*+\-/=?^_`{|}~]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(value) && value.length <= 254;
const failure = message => Object.assign(new Error(message), {status:503});
export function gmailMessage(from,to,subject,text){
  if(!address(from)||!address(to))throw failure('Invalid email address for delivery.');
  const subjectHeader = '=?UTF-8?B?'+base64(String(subject))+'?=';
  const body = base64(String(text)).match(/.{1,76}/g)?.join('\r\n') || '';
  return base64url([
    `From: Genesis Transport <${from}>`, `To: ${to}`, `Subject: ${subjectHeader}`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64', '', body, ''
  ].join('\r\n'));
}
// Refresh for each send: no cross-tenant token cache, no stored access token.
export async function mail(env,to,subject,text,id,fetcher=fetch){
  const provider = (env.EMAIL_PROVIDER || 'gmail').toLowerCase();
  if(provider==='resend'){
    if(!env.RESEND_API_KEY||!env.MAIL_FROM)throw failure('Email delivery is not configured. Contact support.');
    const response=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env.RESEND_API_KEY}`,'Content-Type':'application/json',...(id?{'Idempotency-Key':id}:{})},body:JSON.stringify({from:env.MAIL_FROM,to:[to],subject,text})});
    if(!response.ok){console.error('Mail provider rejected request',{provider,status:response.status});throw failure('Email delivery failed. Please try again later.');}
    return;
  }
  if(provider!=='gmail'||!env.GMAIL_CLIENT_ID||!env.GMAIL_CLIENT_SECRET||!env.GMAIL_REFRESH_TOKEN||!address(env.GMAIL_FROM))throw failure('Email delivery is not configured. Contact support.');
  const raw=gmailMessage(env.GMAIL_FROM,to,subject,text);
  let token,response;
  try{
    token=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.GMAIL_CLIENT_ID,client_secret:env.GMAIL_CLIENT_SECRET,refresh_token:env.GMAIL_REFRESH_TOKEN,grant_type:'refresh_token'})});
    if(!token.ok){let reason;try{reason=(await token.json()).error}catch{}console.error('Gmail OAuth refresh failed',{status:token.status,reason:['invalid_grant','invalid_client','unauthorized_client','invalid_scope'].includes(reason)?reason:'other'});throw failure('Email delivery failed. Please try again later.');}
    const credentials=await token.json();
    if(typeof credentials.access_token!=='string'||!credentials.access_token)throw failure('Email delivery failed. Please try again later.');
    response=await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:`Bearer ${credentials.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({raw})});
    if(!response.ok){console.error('Gmail send rejected',{status:response.status});throw failure('Email delivery failed. Please try again later.');}
    const result=await response.json();
    if(typeof result.id!=='string'||!result.id)throw failure('Email delivery could not be confirmed. Please try again later.');
  }catch(e){if(e.status===503)throw e;console.error('Gmail transport failure');throw failure('Email delivery failed. Please try again later.');}
}
