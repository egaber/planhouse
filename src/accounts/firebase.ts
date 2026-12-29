/** What cloud accounts use of the Firebase SDK. It is loaded only on a site that has a cloud. */
export { initializeApp } from 'firebase/app';
export {
  browserLocalPersistence,browserSessionPersistence,createUserWithEmailAndPassword,deleteUser,EmailAuthProvider,getAuth,GoogleAuthProvider,
  onAuthStateChanged,reauthenticateWithCredential,reauthenticateWithPopup,sendEmailVerification,sendPasswordResetEmail,setPersistence,
  signInWithEmailAndPassword,signInWithPopup,signOut,updatePassword,updateProfile,
} from 'firebase/auth';
export { Bytes,collection,doc,getDocFromServer,getDocsFromServer,getFirestore,onSnapshot,runTransaction } from 'firebase/firestore';
