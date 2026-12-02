// What each README screenshot shows, how to reach it with the real app, and what the arrows say.
// English text is used in the README images. Persian text is only for private review images.
const A = (sel, en, fa) => ({ sel, en, fa });

const BASE = [
  {
    id: 'welcome-1-intro', scenario: 'welcome', steps: [],
    title: { en: 'First start: welcome screen', fa: 'اولین اجرا: صفحه خوش‌آمدگویی' },
    sub: { en: 'The first thing a new user sees. It must explain the idea and build trust in ten seconds.', fa: 'اولین چیزی که کاربر جدید می‌بیند. باید در ده ثانیه ایده را بگوید و اعتماد بسازد.' },
    annots: [
      A('.display', 'The headline. One sentence that says what the app is for.', 'تیتر اصلی. یک جمله که می‌گوید برنامه برای چیست.'),
      A('.promises', 'The three promises: a map not a vault, everything stays local, open source. Keep them short and true.', 'سه قول برنامه: نقشه است نه گاوصندوق، همه‌چیز روی همین کامپیوتر می‌ماند، متن‌باز است. باید کوتاه و واقعی باشند.'),
      A('.welcome-panel .btn-primary', 'The only action on this screen.', 'تنها دکمه‌ی این صفحه.'),
      A('.fine', 'A plain disclaimer: this is not a legal will.', 'توضیح ساده: این برنامه وصیت‌نامه‌ی قانونی نیست.'),
      A('.welcome-steps', 'Setup takes three short steps.', 'راه‌اندازی فقط سه قدم کوتاه دارد.'),
      A('[data-annot=language-select]', 'Language picker: nine languages, including right-to-left Arabic. It starts in your system language.', 'انتخاب زبان: نه زبان، از جمله عربی راست‌به‌چپ. به‌طور پیش‌فرض زبان سیستم شما انتخاب می‌شود.'),
    ],
  },
  {
    id: 'welcome-2-setup', scenario: 'welcome', steps: [{ click: 'Get started' }, { wait: 300 }],
    title: { en: 'Setup: your name and a starting point', fa: 'راه‌اندازی: نام و نقطه شروع' },
    sub: { en: 'A starting point pre-fills empty prompts so nobody faces a blank page.', fa: 'نقطه شروع فقط سرفصل‌های خالی اضافه می‌کند تا کاربر با صفحه سفید روبه‌رو نشود.' },
    annots: [
      A('[data-annot=welcome-name]', 'Your name. It is printed on the cover of the guide. Optional.', 'نام شما. روی جلد راهنمای چاپی می‌آید. اختیاری است.'),
      A('[data-annot=welcome-templates]', 'Starting points. Each adds empty prompts that fit a kind of life, including one for crypto holders.', 'نقطه‌های شروع. هر کدام سرفصل‌های خالی مناسب یک نوع زندگی اضافه می‌کند؛ یکی هم برای دارندگان کریپتو.'),
      A('.choice.on', 'The selected option is highlighted.', 'گزینه انتخاب‌شده پررنگ می‌شود.'),
      A('.welcome-panel .btn-primary', 'Continue to protection.', 'ادامه به بخش محافظت.'),
    ],
  },
  {
    id: 'welcome-3-protect', scenario: 'welcome', steps: [{ type: ['Your name', 'Alex Morgan'] }, { click: 'Continue' }, { wait: 300 }],
    title: { en: 'Setup: optional passphrase', fa: 'راه‌اندازی: رمز عبارت اختیاری' },
    sub: { en: 'Encryption is offered, never forced. The wording is honest about what happens if it is forgotten.', fa: 'رمزگذاری پیشنهاد می‌شود، اجباری نیست. متن صادقانه می‌گوید اگر فراموش شود چه می‌شود.' },
    annots: [
      A('[data-annot=welcome-passphrase]', 'Passphrase and repeat field. At least 10 characters. Nothing is sent anywhere.', 'رمز عبارت و تکرار آن. حداقل ۱۰ کاراکتر. هیچ‌چیز به جایی فرستاده نمی‌شود.'),
      A('#pass-hint', 'Honest warning: a forgotten passphrase cannot be recovered, so keep a printed copy.', 'هشدار صادقانه: رمز فراموش‌شده بازیابی نمی‌شود، پس یک نسخه چاپی نگه دارید.'),
      A('.welcome-panel .btn-ghost', 'Skip: the file is stored without encryption and can be protected later.', 'رد کردن: فایل بدون رمزگذاری ذخیره می‌شود و بعداً هم می‌شود رمز گذاشت.'),
    ],
  },

  {
    id: 'dashboard', scenario: 'main', steps: [{ wait: 400 }],
    title: { en: 'Overview', fa: 'صفحه اصلی (نمای کلی)' },
    sub: { en: 'Where the user lands every day: how ready the guide is and what to do next.', fa: 'جایی که کاربر هر بار وارد می‌شود: چقدر آماده است و قدم بعدی چیست.' },
    annots: [
      A('.hero-number', 'Readiness score. It counts only entries that say where something is or how to reach it.', 'امتیاز آمادگی. فقط موردهایی حساب می‌شوند که بگویند چیزی کجاست یا چطور به آن برسیم.'),
      A('[data-annot=route]', 'Ten steps on one line. Filled dots are done; the ringed one is next.', 'ده قدم روی یک خط. نقطه‌های پر انجام شده‌اند؛ نقطه‌ی حلقه‌دار قدم بعدی است.'),
      A('[data-annot=next-steps]', 'What is left, in plain words, each with a button that opens the right place.', 'کارهای باقی‌مانده به زبان ساده، هرکدام با دکمه‌ای که به جای درست می‌رود.'),
      A('[data-annot=sections-list]', 'The seven parts of the guide and how many entries are complete.', 'هفت بخش راهنما و تعداد موردهای کامل‌شده در هرکدام.'),
      A('[data-annot=nav-sections]', 'Sidebar: jump to any section. The number is how many entries it has.', 'نوار کناری: پرش به هر بخش. عدد کنارش تعداد موردهای آن است.'),
      A('[data-annot=save-state]', 'Saving is automatic. This always shows the real state.', 'ذخیره خودکار است. این نشانگر همیشه وضعیت واقعی را نشان می‌دهد.'),
    ],
  },
  {
    id: 'section-contacts', scenario: 'main', steps: [{ click: 'Who to call', scope: '.nav-item' }, { wait: 300 }],
    title: { en: 'A section: Who to call', fa: 'یک بخش: چه کسانی را خبر کنیم' },
    sub: { en: 'Every section works the same way: a list, an Add button, and an editor.', fa: 'همه‌ی بخش‌ها یک شکل کار می‌کنند: یک فهرست، دکمه افزودن و یک ویرایشگر.' },
    annots: [
      A('[data-annot=add-button]', 'Add a new entry. It opens the editor on the right.', 'افزودن مورد جدید. ویرایشگر از سمت راست باز می‌شود.'),
      A('[data-annot=entry-list]', 'One row per entry, most urgent first for people. Click a row to edit it.', 'هر مورد یک سطر. برای افراد، اضطراری‌ترین اول است. روی سطر بزنید تا ویرایش شود.'),
      A('.badge-brand', 'Priority badge: who to call first.', 'برچسب اولویت: اول به چه کسی زنگ بزنند.'),
      A('.badge-warn', 'A gentle flag on an entry that does not yet say how to reach it. It still counts as a note, not as done.', 'پرچم ملایم روی موردی که هنوز نگفته چطور می‌شود به آن رسید. هنوز «کامل» حساب نمی‌شود.'),
      A('.entry-actions', 'Edit, duplicate or delete.', 'ویرایش، تکثیر یا حذف.'),
    ],
  },
  {
    id: 'entry-editor', scenario: 'main', steps: [
      { click: 'Accounts & assets', scope: '.nav-item' }, { wait: 200 }, { click: 'Add account' }, { wait: 300 },
      { type: ['Provider or name', 'Hardware wallet'] },
      { type: ['Where is the login information kept?', 'Device in the home safe'] },
      { type: ['Notes', 'abandon ability able about above absent absorb abstract absurd abuse access accident'] }, { wait: 300 }, { scrollBottom: '.dialog-body' },
    ],
    title: { en: 'The editor and the secret warning', fa: 'ویرایشگر و هشدار اطلاعات محرمانه' },
    sub: { en: 'If a note looks like a recovery phrase, key, card number or password, the app warns. It never blocks saving.', fa: 'اگر متنی شبیه سید فریز، کلید، شماره کارت یا رمز باشد برنامه هشدار می‌دهد. ولی ذخیره را مسدود نمی‌کند.' },
    annots: [
      A('.drawer .field:nth-child(2)', 'Plain labels, no jargon. A required field says why it is needed.', 'برچسب‌های ساده بدون اصطلاح فنی. فیلد اجباری دلیلش را می‌گوید.'),
      A('.drawer .field:nth-child(3)', 'Say where the login is kept. The hint reminds you never to write the secret itself.', 'بنویسید اطلاعات ورود کجا نگهداری می‌شود. راهنما یادآوری می‌کند خود رمز را ننویسید.'),
      A('[data-annot=secret-warning]', 'The warning: this looks like a recovery phrase. Everything is checked on this computer only.', 'هشدار: این متن شبیه سید فریز است. همه‌چیز فقط روی همین کامپیوتر بررسی می‌شود.'),
      A('.drawer .form-actions .btn-primary', 'Save. It stays enabled: the choice is always the user\'s.', 'ذخیره. فعال می‌ماند: تصمیم همیشه با کاربر است.'),
    ],
  },
  {
    id: 'guide-mode', scenario: 'main', steps: [
      { key: 'Escape' }, { wait: 200 }, { click: 'Guide mode', scope: '.nav-item' }, { wait: 200 },
      { click: 'Next question' }, { click: 'Next question' }, { click: 'Next question' }, { wait: 300 },
    ],
    title: { en: 'Guide mode', fa: 'حالت راهنما' },
    sub: { en: 'One plain question at a time. Ten minutes from empty to a usable guide.', fa: 'هر بار فقط یک سؤال ساده. در ده دقیقه از صفر به یک راهنمای قابل‌استفاده.' },
    annots: [
      A('[data-annot=guide-progress]', 'Progress: seven questions. Click a segment to jump.', 'پیشرفت: هفت سؤال. روی هر بخش بزنید تا بپرید.'),
      A('[data-annot=guide-question]', 'The question, in everyday language.', 'سؤال، به زبان روزمره.'),
      A('[data-annot=guide-added]', 'What has been added so far for this question.', 'آنچه تا اینجا برای این سؤال اضافه شده.'),
      A('[data-annot=guide-form]', 'A short form with only the key fields. Add as many as you like.', 'فرم کوتاه فقط با فیلدهای اصلی. هر تعداد خواستید اضافه کنید.'),
      A('.guide-nav', 'Back, or skip to the next question. Nothing is forced.', 'برگشت، یا رد شدن به سؤال بعد. هیچ‌چیز اجباری نیست.'),
    ],
  },
  {
    id: 'export', scenario: 'main', steps: [{ click: 'Print and backup', scope: '.nav-item' }, { wait: 300 }],
    title: { en: 'Print, back up and remind', fa: 'چاپ، پشتیبان و یادآور' },
    sub: { en: 'The paper copy is what the family will actually use.', fa: 'نسخه کاغذی همان چیزی است که خانواده واقعاً استفاده می‌کند.' },
    annots: [
      A('[data-annot=pdf-sections]', 'Choose which sections go on paper. Empty sections are disabled.', 'انتخاب کنید کدام بخش‌ها چاپ شوند. بخش‌های خالی غیرفعال‌اند.'),
      A('[data-annot=pdf-button]', 'Creates the printable PDF with a cover page.', 'PDF قابل چاپ را با صفحه جلد می‌سازد.'),
      A('[data-annot=backup-panel]', 'Save or restore a backup. It is encrypted when a passphrase is set.', 'ذخیره یا بازیابی پشتیبان. اگر رمز عبارت گذاشته باشید رمزگذاری‌شده است.'),
      A('[data-annot=reminder-panel]', 'A repeating three-month reminder you can add to any calendar.', 'یادآور تکرارشونده‌ی سه‌ماهه که به هر تقویمی اضافه می‌شود.'),
    ],
  },
  {
    id: 'settings', scenario: 'main', steps: [{ click: 'Settings', scope: '.nav-item' }, { wait: 300 }],
    title: { en: 'Settings', fa: 'تنظیمات' },
    sub: { en: 'Protection, appearance and updates in one calm page.', fa: 'محافظت، ظاهر و آپدیت‌ها در یک صفحه آرام.' },
    annots: [
      A('[data-annot=name-field]', 'The name printed on the guide.', 'نامی که روی راهنما چاپ می‌شود.'),
      A('[data-annot=language-select]', 'Change the language at any time. It also changes the printed guide and the calendar reminder.', 'زبان را هر زمان عوض کنید. زبان راهنمای چاپی و یادآور تقویم هم عوض می‌شود.'),
      A('[data-annot=protection-panel]', 'Shows whether the file is encrypted and lets you add or remove a passphrase.', 'نشان می‌دهد فایل رمزگذاری شده یا نه و اجازه می‌دهد رمز اضافه یا حذف کنید.'),
      A('[data-annot=updates-panel]', 'Update status and a plain explanation of the only network request the app makes.', 'وضعیت آپدیت و توضیح ساده درباره تنها درخواست شبکه‌ای که برنامه می‌زند.'),
    ],
  },

  {
    id: 'compact-menu', scenario: 'main', steps: [{ click: 'Overview', scope: '.nav-item' }, { resize: [760, 660] }, { wait: 500 }],
    title: { en: 'Small windows: the menu folds', fa: 'پنجره کوچک: منو جمع می‌شود' },
    sub: { en: 'Park the app in a corner of the screen. The menu folds to icons on its own, and you can fold or open it with the button.', fa: 'برنامه را گوشه صفحه بگذارید. منو خودش به آیکن تبدیل می‌شود و با دکمه هم می‌توانید آن را ببندید یا باز کنید.' },
    annots: [
      A('[data-annot=menu-toggle]', 'Fold or open the menu. The choice is remembered.', 'بستن یا باز کردن منو. انتخاب شما به خاطر سپرده می‌شود.'),
      A('[data-annot=nav-sections]', 'Icons stay in place, with tooltips and the entry counts hidden until there is room.', 'آیکن‌ها سر جایشان می‌مانند؛ متن‌ها وقتی جا باشد دوباره دیده می‌شوند.'),
      A('[data-annot=readiness]', 'The content reflows to fit a small window, down to 600 px wide.', 'محتوا خودش با پنجره کوچک جور می‌شود، تا عرض ۶۰۰ پیکسل.'),
    ],
  },
  {
    id: 'rtl-arabic', scenario: 'main', steps: [{ resize: [1280, 800] }, { wait: 300 }, { clickSel: '[data-annot=menu-toggle]' }, { wait: 300 }, { click: 'Settings', scope: '.nav-item' }, { wait: 300 }, { select: 'ar' }, { wait: 500 }, { click: 'نظرة عامة', scope: '.nav-item' }, { wait: 500 }],
    title: { en: 'Right-to-left languages', fa: 'زبان‌های راست‌به‌چپ' },
    sub: { en: 'In Arabic the whole layout mirrors: the menu moves to the right and arrows flip.', fa: 'در عربی کل چیدمان آینه‌ای می‌شود: منو به راست می‌رود و فلش‌ها برعکس می‌شوند.' },
    annots: [
      A('[data-annot=nav-sections]', 'The menu sits on the right.', 'منو سمت راست قرار می‌گیرد.'),
      A('[data-annot=readiness]', 'Numbers and the progress route keep their natural direction.', 'اعداد و مسیر پیشرفت جهت طبیعی خودشان را نگه می‌دارند.'),
      A('[data-annot=sections-list]', 'Section names, arrows and spacing are mirrored.', 'نام بخش‌ها، فلش‌ها و فاصله‌ها آینه‌ای می‌شوند.'),
    ],
  },
  {
    id: 'update-box', scenario: 'update', steps: [{ wait: 600 }],
    title: { en: 'An update, with a deadline', fa: '' },
    sub: { en: 'For a required update the box shows what is new and when the app will need it. The notice is signed, so it cannot be faked.', fa: '' },
    annots: [
      A('[data-annot=update-box]', 'The update box: title and release notes come from the signed notice on your server.', ''),
      A('.update-box .notes', 'What is new, in plain language.', ''),
      A('[data-annot=update-deadline]', 'The date after which the app has to be updated before it opens. The 10 days start the first time this computer opens the app after the release, not on the day you publish.', ''),
      A('.update-actions', 'Install now from inside the app, or hide the box until the next start.', ''),
    ],
  },
  {
    id: 'update-gate', scenario: 'required', steps: [{ wait: 600 }],
    title: { en: 'Update required: the app will not open', fa: '' },
    sub: { en: 'After the 10 days the app shows only this screen until it is updated. The guide stays safe on the computer, and a copy of the file can still be saved.', fa: '' },
    annots: [
      A('[data-annot=update-gate] h1', 'After the grace period the app does not open until it is updated. Nothing else is shown.', ''),
      A('[data-annot=update-gate] .btn-primary', 'Install from here: the file is downloaded, checked against the signature and fingerprint, then installed.', ''),
      A('[data-annot=update-gate] .fine', 'An update never changes or deletes the guide.', ''),
      A('[data-annot=update-gate] .btn-ghost', 'A copy of the file can be saved first, without opening it.', ''),
    ],
  },
  {
    id: 'locked', scenario: 'locked', steps: [{ wait: 400 }],
    title: { en: 'Locked screen', fa: 'صفحه قفل' },
    sub: { en: 'With a passphrase set, the file is encrypted and the app locks itself after inactivity.', fa: 'وقتی رمز عبارت تنظیم شده باشد فایل رمزگذاری است و برنامه بعد از مدتی بی‌کاری خودش قفل می‌شود.' },
    annots: [
      A('[data-annot=unlock-card]', 'Unlock screen. Wrong guesses are slowed down.', 'صفحه باز کردن قفل. حدس‌های اشتباه تکراری کند می‌شوند.'),
      A('.lock-card .input', 'The passphrase never leaves this computer.', 'رمز عبارت هرگز از این کامپیوتر خارج نمی‌شود.'),
      A('.lock-card .link-btn', 'If it is forgotten, the only option is to erase and start over, after typing ERASE.', 'اگر فراموش شود تنها راه پاک کردن و شروع دوباره است، آن هم بعد از تایپ ERASE.'),
    ],
  },
  {
    id: 'review-reminder', scenario: 'stale', steps: [{ wait: 400 }],
    title: { en: 'Three-month check', fa: 'بازبینی سه‌ماهه' },
    sub: { en: 'After 90 days the overview asks the user to confirm that the guide is still correct.', fa: 'بعد از ۹۰ روز صفحه اصلی از کاربر می‌خواهد درست بودن راهنما را تأیید کند.' },
    annots: [
      A('[data-annot=review-banner]', 'The reminder appears by itself after 90 days and says how long it has been.', 'یادآور بعد از ۹۰ روز خودش ظاهر می‌شود و می‌گوید چند روز گذشته.'),
      A('.review-banner .btn', 'Confirming resets the clock for another three months.', 'تأیید کردن شمارنده را برای سه ماه دیگر صفر می‌کند.'),
      A('.route li.next', 'The review step also shows as the next step in the route.', 'قدم بازبینی در مسیر هم به‌عنوان قدم بعدی دیده می‌شود.'),
    ],
  },
];

module.exports = [...BASE, ...require('./shots-spec-extra.cjs')];
