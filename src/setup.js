import { timingSafeEqual, pbkdf2, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
const derive=promisify(pbkdf2);
export const validEmail=e=>typeof e==='string'&&e.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const validPassword=(p,c)=>typeof p==='string'&&p.length>=12&&p.length<=128&&p===c;
export const setupSecretMatches=(provided,configured)=>typeof configured==='string'&&configured.length>=32&&typeof provided==='string'&&Buffer.byteLength(provided)===Buffer.byteLength(configured)&&timingSafeEqual(Buffer.from(provided),Buffer.from(configured));
export async function password(p,s=randomBytes(16).toString('hex')){return s+':'+(await derive(p,s,600000,32,'sha256')).toString('hex')}
export async function bootstrap({sql,env,secret,email,name,p,confirm,limit,key,sendCode,uuid,err}){
 if(!env.BOOTSTRAP_SECRET)err(403,'Developer setup is disabled.');
 await limit('bootstrap:'+key,5,3600);
 if(!setupSecretMatches(secret,env.BOOTSTRAP_SECRET))err(403,'Invalid setup secret.');
 if(!validEmail(email)||!name||!validPassword(p,confirm))err(400,'Enter a valid name, email and matching passwords (12–128 characters).');
 const [existing]=await sql`SELECT id FROM accounts WHERE role='developer'`;
 if(existing)err(409,'Developer already initialized. Log in or verify the existing account.');
 const rows=await sql`INSERT INTO accounts(id,email,name,phone,kind,company,password,role) VALUES(${uuid()},${email},${name},'','personal','',${await password(p)},'developer') ON CONFLICT DO NOTHING RETURNING *`;
 if(!rows.length)err(409,'Developer already initialized or email already registered. Use a different email or contact the deployment owner.');
 try{await sendCode(rows[0],'verify');return {verify:true,email};}catch(e){if(e.status===429||e.status===503)return {verify:true,email,warning:'Developer account created, but verification email could not be sent. Check email configuration and resend.'};throw e;}
}
