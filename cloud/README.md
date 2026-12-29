# Accounts in the cloud

As delivered, Planhouse keeps every account in the browser it was made in, encrypted with its
password. Nothing needs to be set up for that, and nothing is sent anywhere.

With a Firebase project of your own, people can sign in from every device and find their plans there.
This takes a Google account and Node.js on your computer. The free plan of Firebase is enough, and no
payment card is needed.

Plans do not move between the two kinds. Whoever already has plans in the browser should export them
before you switch, and import them afterwards.

## Set-up

1. **Create the project.** Open the [Firebase console](https://console.firebase.google.com/) and
   create a new project. Google Analytics is not needed. Note the *project ID* that is shown below
   the name; it cannot be changed later.

2. **Switch on the two ways to sign in.** Open **Security → Authentication**
   ([direct link](https://console.firebase.google.com/project/_/authentication/providers)), click
   **Get started** if it is shown, and choose the tab **Sign-in method**:
   - **Email/Password**: enable the first switch, leave *Email link* off, save.
   - **Google**: enable it, choose a support e-mail address, save.

3. **Allow the address of the site.** Under **Authentication → Settings → Authorized domains**
   ([direct link](https://console.firebase.google.com/project/_/authentication/settings)) add the
   domain of your GitHub Pages, without `https://` and without a path: `egaber.github.io`. For work on
   your own computer, open the development server as `http://localhost:5191` and add `localhost` if it
   is not in the list.

4. **Create the database.** Open **Databases & Storage → Firestore**
   ([direct link](https://console.firebase.google.com/project/_/firestore)) and click
   **Create database**. Take the Standard edition, keep the database ID `(default)`, choose a location
   near your visitors (it cannot be changed later), and start in **production mode**, which refuses
   everything until the next step.

5. **Deploy the rules.** They decide who may read and write what. In a terminal, in the folder
   `cloud`, with your own project ID:

   ```
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules --project your-project-id
   ```

   It ends with *Deploy complete!* Do this again whenever `firestore.rules` changes.

6. **Register the site.** In **Project settings → General → Your apps**, click the web icon `</>`,
   enter any nickname, leave *Firebase Hosting* off and register. The console shows a `firebaseConfig`.

7. **Paste it into `public/accounts.json`.** This file is JSON, so the names need quotes:

   ```json
   {
     "firebase": {
       "apiKey": "AIza…",
       "authDomain": "your-project-id.firebaseapp.com",
       "projectId": "your-project-id",
       "appId": "1:…:web:…"
     }
   }
   ```

   `apiKey`, `authDomain` and `projectId` are required. If you skipped Google in step 2, add
   `"google": false` beside `"firebase"`, and its button disappears.

8. **Publish the site and try it.** Create an account, save a plan, and sign in from another device.
   Then sign in with a second account: its list of plans must be empty.

If the settings are incomplete, the page says so instead of storing plans in the browser. To go back,
write `{"firebase": null}`.

## Who can see what

- **The key in `accounts.json` is not a secret.** It only tells Google which project is meant, and
  every visitor can read it. Access is decided by the sign-in and by `firestore.rules`.
- The rules let people reach only what lies under their own user ID, `users/{uid}/plans/…`. They also
  check the type and the size of what is written. Everything else is refused.
- **You, as the owner of the project, can read all plans** in the Firebase console, and so can everybody
  you add to the project. Unlike plans in the browser, they are not encrypted with the password. Tell
  the people who use your site.
- Leave **Email enumeration protection** switched on (**Authentication → Settings → User actions**).
  Then neither a failed sign-in nor a password reset tells whether an address has an account.

## Limits of the free plan

Firebase limits the stored data, the reads, writes and deletions per day, and the outgoing traffic.
Google changes these numbers from time to time; the current ones are listed under
[Firestore quotas](https://firebase.google.com/docs/firestore/quotas) and
[Authentication limits](https://firebase.google.com/docs/auth/limits), and your own use is shown in the
console. Pictures take up most of the space, because they are kept in the database: Firebase Storage
would need a paid plan. When a limit is reached, the page tells people to try again the next day.
Nobody is charged without a payment card on file.

## If something does not work

| What the page says | What to do |
| --- | --- |
| This web address is missing from the authorised domains | Step 3 |
| This way to sign in is not switched on | Step 2 |
| The server refused this | Step 5: the rules are missing or were deployed to another project |
| Its Firebase key was refused | Step 7: copy the `apiKey` again |
| The settings of this site are not complete | Step 7: the message names what is missing |
| The Google window was closed, though it was not | The browser blocks pop-up windows or cookies of `firebaseapp.com` |
