import { AccountError } from './types';

/** One address, however it is typed. */
export const cleanEmail=(email:string)=>email.normalize('NFKC').trim().toLowerCase();
export function checkedEmail(email:string){
  const clean=cleanEmail(email);
  if(clean.length>254||!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(clean))
    throw new AccountError('email','Please enter a complete e-mail address, such as name@example.com.');
  return clean;
}
export const checkedName=(name:string,email:string)=>name.normalize('NFC').replace(/\s+/g,' ').trim().slice(0,80)||email.split('@')[0];

const shortest=8;
const common=/^(password|passwort|passw0rd|qwerty|qwertz|qwertyui(op)?|asdfghjkl?|iloveyou|letmein|welcome|admin(istrator)?|planhouse|sunshine|princess|football|baseball|superman|dragon|monkey|changeme|1q2w3e4r(5t)?|1qaz2wsx)[\d\W_]*$/;
/** What is wrong with a new password. Nothing, if it may be used. */
export function weakness(password:string,email=''):string|undefined{
  const low=password.normalize('NFKC').toLowerCase(),letters=[...low],mail=cleanEmail(email);
  if(letters.length<shortest)return `Use at least ${shortest} characters.`;
  const steps=new Set(letters.slice(1).map((c,i)=>c.codePointAt(0)!-letters[i].codePointAt(0)!));
  // One character or a short group over and over, or 12345678 and the like.
  if(/^(.{1,3})\1+.?$/u.test(low)||steps.size===1||/^(1234567890|0987654321)\d*$/.test(low)||common.test(low))
    return 'That password is one of the first that people try. A few unrelated words are safer and easier to remember.';
  if(mail&&(low===mail||low===mail.split('@')[0]))return 'Choose something other than your e-mail address.';
}
export function demandStrong(password:string,email:string){
  const wrong=weakness(password,email);
  if(wrong)throw new AccountError('weak',wrong);
}
