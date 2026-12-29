import { AccountError } from './types';

const signedOut='You are signed out. Sign in again to go on.',mismatch='The e-mail address or the password is not right.';
const offline='The server cannot be reached. Check your internet connection and try again.';
const closed='The Google window was closed before you were signed in.',used='This site has used up its free storage or its allowance for today. Please try again tomorrow.';
/** What the codes of Firebase Authentication and Cloud Firestore mean for the person in front of the screen. */
const faults:Readonly<Record<string,readonly [AccountError['code'],string]>>={
  'auth/email-already-in-use':['exists','There is already an account for this e-mail address. Sign in instead.'],
  'auth/account-exists-with-different-credential':['exists','There is already an account for this e-mail address. Sign in with its password instead.'],
  'auth/invalid-email':['email','Please enter a complete e-mail address, such as name@example.com.'],
  'auth/missing-email':['email','Please enter your e-mail address.'],
  'auth/weak-password':['weak','That password is too easy to guess. Please choose a longer one.'],
  'auth/password-does-not-meet-requirements':['weak','That password does not meet the rules of this site. Please choose a longer one with letters, digits and signs.'],
  // One answer for an unknown address and a wrong password, so that nobody can find out who has an account.
  'auth/invalid-credential':['password',mismatch],
  'auth/invalid-login-credentials':['password',mismatch],
  'auth/wrong-password':['password',mismatch],
  'auth/user-not-found':['password',mismatch],
  'auth/missing-password':['password','Please enter your password.'],
  'auth/too-many-requests':['password','That were too many attempts in a short time. Wait a few minutes, or set a new password.'],
  'auth/user-disabled':['unknown','This account was switched off. Please ask the owner of this site.'],
  'auth/requires-recent-login':['unknown',signedOut],
  'auth/user-token-expired':['unknown',signedOut],
  'auth/invalid-user-token':['unknown',signedOut],
  'auth/user-signed-out':['unknown',signedOut],
  'auth/user-mismatch':['password','That is another Google account than the one you are signed in with.'],
  'auth/network-request-failed':['network',offline],
  'auth/timeout':['network',offline],
  'auth/popup-blocked':['network','Your browser blocked the Google window. Allow pop-up windows for this page and try again.'],
  'auth/popup-closed-by-user':['network',closed],
  'auth/cancelled-popup-request':['network',closed],
  'auth/user-cancelled':['network',closed],
  'auth/operation-not-allowed':['network','This way to sign in is not switched on for this site. Please tell its owner.'],
  'auth/admin-restricted-operation':['network','This site does not take new accounts at the moment.'],
  'auth/unauthorized-domain':['network','This web address is missing from the authorised domains of the site. Please tell its owner.'],
  'auth/invalid-api-key':['network','The settings of this site are not right: its Firebase key was refused. Please tell its owner.'],
  'auth/web-storage-unsupported':['storage','This browser does not let the page store anything, so you cannot be signed in. Allow site data for this page and try again.'],
  'auth/quota-exceeded':['network',used],
  'resource-exhausted':['storage',used],
  unauthenticated:['unknown',signedOut],
  'permission-denied':['network','The server refused this. Sign out and in again. If that does not help, please tell the owner of this site.'],
  unavailable:['network',offline],
  'deadline-exceeded':['network','Your connection is too slow at the moment, and the server stopped waiting. Please try again.'],
  aborted:['network','The same plan is being saved on another device. Please try again.'],
  'not-found':['missing','This is no longer there. It may have been deleted on another device.'],
};
export function faultOf(e:unknown):AccountError{
  if(e instanceof AccountError)return e;
  const code=String((e as {code?:unknown}|null)?.code??'').replace(/^auth\/api-key-not-valid.*/,'auth/invalid-api-key');
  return new AccountError(...faults[code]??['network',`The server gave an answer that this page does not understand${code&&` (${code})`}. Please try again.`]);
}
