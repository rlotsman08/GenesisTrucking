// Expensive bcrypt computation runs in PostgreSQL rather than the Worker.
// Random per-password prehash salt avoids bcrypt's 72-byte truncation and
// unsalted prehash reuse. All SQL values are bound parameters.
const format=/^v43:([a-f0-9]{32}):(\$2a\$12\$[./A-Za-z0-9]{53})$/;
const encoder=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
async function prehash(p,salt){return hex(await crypto.subtle.digest('SHA-256',encoder.encode('genesis-password-v43:'+salt+':'+p)));}
export async function password(sql,p){
 if(typeof p!=='string'||p.length<12||p.length>128)throw new Error('Invalid password length');
 const salt=hex(crypto.getRandomValues(new Uint8Array(16)));
 const input=await prehash(p,salt);
 const [row]=await sql`SELECT crypt(${input},gen_salt('bf',12)) AS hash`;
 const result='v43:'+salt+':'+row?.hash;
 if(!format.test(result))throw new Error('Invalid database password hash');
 return result;
}
export async function verifyPassword(sql,p,stored){
 if(typeof p!=='string'||p.length>128||typeof stored!=='string')return false;
 const m=format.exec(stored);if(!m)return false; // Legacy accounts must reset via email OTP.
 const input=await prehash(p,m[1]);
 const [row]=await sql`SELECT crypt(${input},${m[2]}) = ${m[2]} AS valid`;
 return row?.valid===true;
}
