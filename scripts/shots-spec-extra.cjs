// More README screenshots: every section, the newer features, and the key cards. English only.
// Scenarios: sections (demo data), secure (protected guide), update (demo update with a pretend download), static (PDF pages).
const fs = require('node:fs');
const path = require('node:path');
const A = (sel, en) => ({ sel, en, fa: '' });
const T = (en) => ({ en, fa: '' });
const rectsFile = path.join(__dirname, '..', 'docs', 'raw', 'pdfrects.json');
const R = fs.existsSync(rectsFile) ? JSON.parse(fs.readFileSync(rectsFile, 'utf8')) : {};
const CARDS = '/tmp/shots/cards.pdf.txt';
const nav = (label) => [{ click: label, scope: '.nav-item' }, { wait: 350 }];

module.exports = [
  // ------------------------------------------------------------------ sections
  {
    id: 'section-documents', scenario: 'sections', steps: nav('Important documents'),
    title: T('Important documents'), sub: T('Say where each paper is. Add an expiry date and the app counts down for you.'),
    annots: [
      A('[data-annot=add-button]', 'Add a paper. You never copy numbers into the app, only say where it is kept.'),
      A('.entry-row:nth-child(1) .entry-main', 'One row per document: its name first, then where to find it.'),
      A('.entry-row:nth-child(1) .entry-meta', 'The badge counts down to the expiry or renewal date. It appears 90 days ahead, so a passport is renewed in time.'),
      A('.entry-row:nth-child(1) .entry-actions', 'Edit, duplicate or delete.'),
    ],
  },
  {
    id: 'section-belongings', scenario: 'sections', steps: nav('Where things are'),
    title: T('Where things are'), sub: T('The safe, the key, the folder, the box in the bank. Plain words are enough.'),
    annots: [
      A('[data-annot=add-button]', 'Add a place or an object that someone will need to find.'),
      A('.entry-row:nth-child(1) .entry-main', 'The location is the heart of every entry: say exactly where, as if guiding a stranger.'),
      A('.entry-row:nth-child(2) .entry-main', 'Crypto hardware wallets belong here too, with a reminder to keep the paper backup somewhere else.'),
      A('[data-annot=entry-list]', 'Rows with a complete location count toward your readiness score.'),
    ],
  },
  {
    id: 'section-accounts', scenario: 'sections', steps: nav('Accounts & assets'),
    title: T('Accounts and assets'), sub: T('Banks, email, subscriptions and crypto. Say where the login is kept, never the password itself.'),
    annots: [
      A('[data-annot=add-button]', 'Add a bank, an email account, a subscription or a crypto wallet.'),
      A('.entry-row:nth-child(1) .entry-main', 'The line under the name says how to get in: for example "password manager, master password in the home safe".'),
      A('.entry-row:nth-child(2) .entry-main', 'For crypto: which device holds it, where the paper backup is, and a note asking the family not to hurry. No seed phrase, ever.'),
      A('.entry-row:nth-child(3) .entry-meta', 'An entry that does not yet say how to reach it is flagged and does not count as done.'),
    ],
  },
  {
    id: 'section-devices', scenario: 'sections', steps: nav('Phones & computers'),
    title: T('Phones and computers'), sub: T('How to open the devices that hold the photos, the codes and the contacts.'),
    annots: [
      A('[data-annot=add-button]', 'Add a phone, a laptop, a tablet or a password manager.'),
      A('.entry-row:nth-child(1) .entry-main', 'Say where the PIN is kept (a sealed envelope, a safe), and how the 2-step login works, not the PIN itself.'),
      A('.entry-row:nth-child(3) .entry-main', 'The password manager is the master key to everything else: make sure someone knows how to open it.'),
    ],
  },
  {
    id: 'section-bills', scenario: 'sections', steps: nav('Bills & subscriptions'),
    title: T('Bills and subscriptions'), sub: T('What to keep paying, what to cancel, and what to decide together.'),
    annots: [
      A('[data-annot=add-button]', 'Add a bill, a rent payment, an insurance or a subscription.'),
      A('.entry-row:nth-child(1) .entry-meta', 'A "next payment or renewal" date adds a countdown badge, here for rent due in a few days.'),
      A('.entry-row:nth-child(2) .entry-main', 'Each bill says what should happen: keep paying, cancel it, or ask someone to decide.'),
    ],
  },
  {
    id: 'section-wishes', scenario: 'sections', steps: nav('Wishes & care'),
    title: T('Wishes and care'), sub: T('The human part: pets, children, funeral wishes and letters to the people you love.'),
    annots: [
      A('[data-annot=add-button]', 'Add a wish, an instruction for someone who depends on you, or a message.'),
      A('.entry-row:nth-child(1) .entry-main', 'Pets and dependants: who takes over, and where the records are.'),
      A('.entry-row:nth-child(2) .entry-main', 'Messages to loved ones: say where the letters are kept.'),
    ],
  },
  // ------------------------------------------------------------------ editor
  {
    id: 'entry-editor-dates', scenario: 'sections', steps: [...nav('Important documents'), { clickSel: '.entry-row:nth-child(1) .entry-main' }, { wait: 400 }],
    title: T('The editor: an expiry date'), sub: T('Documents, accounts and bills can carry a date. Dates show up on the overview and in your calendar.'),
    annots: [
      A('field:Document', 'What the paper is, in your own words.'),
      A('field:Where is it', 'Where to find it. This is the line the family needs.'),
      A('field:Expires or renew by', 'Optional. A passport, a car insurance, a domain name: the app reminds you and can export the dates to your calendar.'),
      A('.form-actions .btn-primary', 'Save the entry.'),
    ],
  },
  {
    id: 'entry-editor-account', scenario: 'sections', steps: [{ key: 'Escape' }, { wait: 300 }, ...nav('Accounts & assets'), { clickSel: '.entry-row:nth-child(1) .entry-main' }, { wait: 400 }, { scrollTo: '.dialog-body .field:nth-last-child(5)' }, { wait: 200 }],
    title: T('The editor: what happens afterwards'), sub: T('Families get stuck on two things: codes sent to a locked phone, and accounts closed too early.'),
    annots: [
      A('field:What should happen to it afterwards?', 'Keep it open, save the data first, turn it into a memorial or close it. "Save the data first" is the safe default.'),
      A('field:How is the 2-step login done?', 'Say how the second step works and where the backup codes are, so nobody is locked out.'),
      A('field:Renews or expires on', 'An optional renewal date for subscriptions, domains and insurance.'),
    ],
  },
  // ------------------------------------------------------------------ overview additions
  {
    id: 'dashboard-coming-up', scenario: 'sections', steps: [{ key: 'Escape' }, { wait: 300 }, ...nav('Overview'), { scrollTo: '[data-annot=legacy-nudge]' }, { wait: 300 }],
    title: T('Overview: what is coming up'), sub: T('Dates from your documents, accounts and bills, soonest first, plus a nudge to set up the official legacy tools.'),
    annots: [
      A('[data-annot=legacy-nudge]', 'A short nudge until at least one platform legacy tool is set up (see the Digital legacy page).'),
      A('[data-annot=coming-up]', 'Everything due in the next three months, and anything that ended in the last month.'),
      A('[data-annot=coming-up] li', 'Each line says what, which date field, and how many days. The button opens the right section.'),
    ],
  },
  // ------------------------------------------------------------------ digital legacy
  {
    id: 'legacy-list', scenario: 'sections', steps: [{ resize: [1280, 1420] }, { wait: 300 }, ...nav('Digital legacy')],
    title: T('Digital legacy'), sub: T('Apple, Google, Facebook and your password manager each have an official way in for someone you trust. Only you can switch them on.'),
    annots: [
      A('[data-annot=legacy-apple]', 'Apple Legacy Contact: a person you choose can request your iCloud data with an access key and a death certificate.'),
      A('[data-annot=legacy-google]', 'Google Inactive Account Manager: after a time you choose, Google sends your data to chosen people or deletes the account.'),
      A('[data-annot=legacy-passwords]', 'Password manager emergency access: a trusted person can request the vault after a waiting period.'),
      A('.page > p.fine', 'Settings change over time. If the wording differs, search for the name in your account settings.'),
    ],
  },
  {
    id: 'legacy-filled', scenario: 'sections', steps: [{ resize: [1280, 800] }, { wait: 300 }, { click: 'I have set this up' }, { type: ['Who did you choose?', 'My sister Anna'] }, { type: ['Where is the access key or kit kept?', 'Printed, in the home safe'] }, { wait: 300 }],
    title: T('Digital legacy: one tool set up'), sub: T('Tick it when it is really done, name the person and say where the access key is. It is printed in the guide.'),
    annots: [
      A('[data-annot=legacy-apple] .check', 'Tick this only when you have really set it up in your Apple account.'),
      A('field:Who did you choose?', 'The person you named in that tool.'),
      A('field:Where is the access key or kit kept?', 'Where the printed key or emergency kit lives. Not the key itself.'),
      A('[data-annot=legacy-apple] .fine', 'Where to find the setting. Search for the name; menus change from time to time.'),
    ],
  },
  {
    id: 'export-dates', scenario: 'sections', steps: nav('Print and backup'),
    title: T('Print, back up and remind: renewal dates'), sub: T('One calendar file for every date in your guide, with a reminder two weeks before.'),
    annots: [
      A('[data-annot=pdf-button]', 'The printable guide: cover, first steps for the family, one card per entry.'),
      A('[data-annot=dates-btn]', 'Renewal dates as a calendar file (.ics). It contains the names of your documents, so use a calendar you trust.'),
      A('[data-annot=reminder-panel]', 'The three-month review reminder as a repeating calendar event.'),
    ],
  },
  // ------------------------------------------------------------------ protected guide: settings, key cards, copies
  {
    id: 'settings-access', scenario: 'secure', steps: [{ type: ['Passphrase', 'harbor lantern winter orchard'] }, { click: 'Unlock' }, { wait: 1800 }, ...nav('Settings'), { type: ['Where is the file or backup kept?', 'USB stick in the desk drawer; copy in the safe-deposit box'] }, { type: ['Who holds the passphrase, or where is it kept?', 'Sealed envelope with my lawyer'] }, { type: ['Who can help them use the app?', 'My brother Sam'] }, { scrollTo: '[data-annot=access-panel]' }, { wait: 400 }],
    title: T('Settings: how your family opens the digital copy'), sub: T('Say where the file is, who holds the passphrase and who can help. It is printed on the cover of the guide.'),
    annots: [
      A('[data-annot=access-panel]', 'Written on the cover page, so someone who finds the file knows what to do. Say where things are, never the passphrase itself.'),
      A('field:Where is the file or backup kept?', 'For example a USB stick in a drawer and a copy in the bank.'),
      A('field:Who holds the passphrase, or where is it kept?', 'A person, a lawyer, a sealed envelope.'),
      A('[data-annot=family-keys-panel]', 'Family key cards: split the passphrase so no single person can open the guide, but a few together can.'),
    ],
  },
  {
    id: 'family-keys-dialog', scenario: 'secure', steps: [{ click: 'Create key cards' }, { wait: 400 }, { type: ['Passphrase', 'harbor lantern winter orchard'] }, { wait: 200 }],
    title: T('Family key cards'), sub: T('Five cards, any three open the guide. The codes go straight into a PDF and never appear on screen.'),
    annots: [
      A('.dialog-body .muted', 'You confirm with your passphrase. Nothing is sent anywhere.'),
      A('field:How many cards?', 'Between 2 and 7 cards. Give each to a different person, or keep one in a bank box.'),
      A('field:How many are needed to open it?', 'Any 3 of 5, for example. One card alone opens nothing.'),
      A('.dialog-foot .btn-primary', 'Saves a PDF to print. Keep the cards on paper, apart from each other.'),
    ],
  },
  {
    id: 'key-cards-made', scenario: 'secure', steps: [{ click: 'Save the cards', scope: '.dialog-foot button' }, { wait: 3500 }, { scrollTo: '[data-annot=family-keys-panel]' }, { wait: 300 }],
    title: T('Key cards created'), sub: T('The app remembers when the cards were made, and forgets them if you change your passphrase.'),
    annots: [
      A('[data-annot=family-keys-panel] .badge', 'Cards made on this date: any 3 of 5 open the guide.'),
      A('[data-annot=family-keys-panel] .btn', 'Make a new set at any time, for example after changing the passphrase.'),
    ],
  },
  {
    id: 'settings-copies', scenario: 'secure', steps: [{ scrollTo: '[data-annot=backup-panel]' }, { click: 'Choose folder' }, { wait: 2500 }],
    title: T('Settings: automatic copies'), sub: T('A fresh copy of your guide in a folder you choose, a few seconds after every change. The last 7 days are kept.'),
    annots: [
      A('[data-annot=backup-panel]', 'Pick a USB stick or a folder that your cloud service syncs. Copies are encrypted exactly when your guide is.'),
      A('[data-annot=backup-panel] code.path', 'Where the copies go.'),
      A('[data-annot=backup-panel] .fine', 'When the last copy was made.'),
      A('[data-annot=backup-panel] .row-gap', 'Copy now, change the folder or stop copying.'),
    ],
  },
  {
    id: 'locked-cards', scenario: 'secure', steps: [{ clickSel: '[data-annot=lock-button]' }, { wait: 700 }, { click: 'Use family key cards' }, { wait: 400 }, { areaFromFile: [CARDS, 0, 2] }, { click: 'Unlock', scope: '.dialog-foot button' }, { wait: 600 }],
    title: T('Opening the guide with family key cards'), sub: T('A relative types the codes from the cards. Typos are pointed out, and the screen says how many cards are still missing.'),
    annots: [
      A('.dialog-body .muted', 'Type or paste one code per line. Capital letters and dashes do not matter.'),
      A('.dialog textarea', 'The codes from the cards. Two are not enough here.'),
      A('.dialog .field-error', 'The screen says exactly what is wrong: too few cards, a typo, or cards from different sets.'),
    ],
  },
  // ------------------------------------------------------------------ updates from inside the app
  {
    id: 'update-installing', scenario: 'update', steps: [{ click: 'Install now' }, { wait: 450 }],
    title: T('Updating inside the app'), sub: T('One click downloads the new version and shows the progress. Nothing is installed until the file is checked.'),
    annots: [
      A('.progress-wrap progress', 'The download is verified against the signed notice before anything is installed.'),
      A('[data-annot=update-box]', 'The update box: what is new, and the date after which the app has to be updated before it opens.'),
    ],
  },
  {
    id: 'update-ready', scenario: 'update', steps: [{ wait: 1800 }],
    title: T('Updating inside the app: ready'), sub: T('Your guide is saved first, then the app restarts on the new version by itself.'),
    annots: [
      A('.progress-wrap .btn-primary', 'Restart to finish. The guide is written to disk before the app closes.'),
      A('.progress-wrap .fine', 'Nothing is applied silently: the new version is only installed when you press this button.'),
    ],
  },
  {
    id: 'update-reminder', scenario: 'remind', steps: [{ wait: 800 }],
    title: T('The reminder box'), sub: T('During the 10 days a box opens every other day, at most once a day. Your guide is never touched by an update.'),
    annots: [
      A('.dialog-head', 'Opens every other day while a required update is waiting.'),
      A('[data-annot=update-reminder] p', 'It says how many days are left. The count starts the first time the app is opened after the update, so nobody loses days they did not have.'),
      A('[data-annot=update-reminder] .btn-primary', 'Install right from the box.'),
      A('.dialog-foot .btn', 'Or be reminded again in two days.'),
    ],
  },
  // ------------------------------------------------------------------ PDF pages (rectangles come from docs/raw/pdfrects.json)
  {
    id: 'pdf-cover', scenario: 'static', image: 'docs/raw/pdfpage-1.png', dpr: 2, rects: R['pdf-cover'] || [],
    title: T('The printed guide: cover page'), sub: T('What the family reads first. It explains itself, so nobody needs the app to understand it.'),
    annots: [
      A('', 'Title and the name of the person who prepared it.'),
      A('', 'The "call these people first" box: the few people to ring before anything else.'),
      A('', 'Three lines on how to use the guide. It says plainly that no passwords are inside.'),
      A('', 'How to open the digital copy: where the file is kept, who holds the passphrase, who can help, and how the key cards work.'),
      A('', 'Contents, in two columns, with the number of entries in each part.'),
      A('', 'The honest note: not a will, no legal force.'),
      A('', 'Page numbers and the name, in case pages get separated.'),
    ],
  },
  {
    id: 'pdf-page', scenario: 'static', image: 'docs/raw/pdfpage-3.png', dpr: 2, rects: R['pdf-page'] || [],
    title: T('The printed guide: a section'), sub: T('One card per entry, the most urgent person first. Clean enough to read in a stressful moment.'),
    annots: [
      A('', 'Section title with a one-line explanation.'),
      A('', 'Each entry is a card that never splits across two pages.'),
      A('', 'The priority tells the family who to ring first.'),
    ],
  },
  {
    id: 'pdf-first-steps', scenario: 'static', image: 'docs/raw/pdfpage-2.png', dpr: 2, rects: R['pdf-first-steps'] || [],
    title: T('The printed guide: first steps'), sub: T('A calm page for the person reading it on the worst day. What to do, in order, and what not to do yet.'),
    annots: [A('', 'It starts with permission to breathe: almost nothing has to be done today.'), A('', 'Do not close the email or phone accounts yet: they receive the codes you will need for everything else.'), A('', 'Do not delete anything, and do not pay anyone who suddenly says they are owed money.')],
  },
  {
    id: 'pdf-legacy', scenario: 'static', image: 'docs/raw/pdfpage-7.png', dpr: 2, rects: R['pdf-legacy'] || [],
    title: T('The printed guide: digital legacy settings'), sub: T('Which official doors were set up, who was chosen and where the access key is kept.'),
    annots: [A('', 'The platform tools that were set up.'), A('', 'The person who was named, and where the key or kit is kept.')],
  },
  {
    id: 'key-cards-pdf', scenario: 'static', image: 'docs/raw/pdfpage-cards.png', dpr: 2, rects: R['key-cards-pdf'] || [],
    title: T('The family key cards (PDF)'), sub: T('Print, cut out and hand to different people. Each card carries its own code and its own instructions.'),
    annots: [A('', 'Which card this is, and whose guide it opens.'), A('', 'The code. It carries its own typo check.'), A('', 'Any 3 of the 5 cards open the guide. One alone opens nothing.'), A('', 'How to use them, and to keep them on paper.')],
  },
];
