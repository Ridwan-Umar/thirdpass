import { randomUUID } from 'node:crypto';

export async function register(organizer, email = randomUUID()+'@example.test') {
  const password = randomUUID();
  const result = await fetch(organizer+'/api/events/auth/register',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:'Demo organizer',email,password})
  });
  if (result.status!==201) throw new Error('Test registration failed: '+result.status);
  const cookie = result.headers.get('set-cookie').split(';')[0];
  return {email,password,cookie};
}

export function asOrganizer(cookie) {
  return (url,options={}) => fetch(url,{...options,headers:{...options.headers,cookie}});
}
