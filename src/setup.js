import {password} from './password.js';
export const validEmail=e=>typeof e==='string'&&e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const validPassword=(p,c)=>typeof p==='string'&&p.length>=12&&p.length<=128&&p===c;
export const setupSecretMatches=(provided,configured)=>{if(typeof configured!=='string'||configured.length<32||typeof provided!=='string'||provided.length!==configured.length)return false;let difference=0;for(let i=0;i<configured.length;i++)difference|=provided.charCodeAt(i)^configured.charCodeAt(i);return difference===0;};
export async function bootstrap({sql,env,secret,email,name,p,confirm,limit,key,sendCode,uuid,err}){
 if(!env.BOOTSTRAP_SECRET)err(403,'Developer setup is disabled.');
 await limit('bootstrap:'+key,5,3600);
 if(!setupSecretMatches(secret,env.BOOTSTRAP_SECRET))err(403,'Invalid setup secret.');
 if(!validEmail(email)||!name||!validPassword(p,confirm))err(400,'Enter a valid name, email and matching passwords (12–128 characters).');
 const [existing]=await sql`SELECT id FROM accounts WHERE role='developer'`;
 if(existing)err(409,'Developer already initialized. Log in or verify the existing account.');
 const rows=await sql`INSERT INTO accounts(id,email,name,phone,kind,company,password,role) VALUES(${uuid()},${email},${name},'','personal','',${await password(sql,p)},'developer') ON CONFLICT DO NOTHING RETURNING *`;
 if(!rows.length)err(409,'Developer already initialized or email already registered. Use a different email or contact the deployment owner.');
 try{await sendCode(rows[0],'verify');return {verify:true,email};}catch(e){if(e.status===429||e.status===503)return {verify:true,email,warning:'Developer account created, but verification email could not be sent. Check email configuration and resend.'};throw e;}
}
