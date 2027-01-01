// עמוד הפרטיות ותנאי השימוש, בשתי השפות. טיוטה: עורך דין צריך לעבור עליה לפני שגובים כסף.
// אם משנים מה נשמר או למי נשלח מידע, חייבים לעדכן כאן גם את התוכן וגם את התאריך.
(function (global) {
  'use strict';
  const mail = global.CP_CONFIG.contactEmail;
  const a = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  const c = (en) => (mail ? `<a href="mailto:${mail}"><bdi>${mail}</bdi></a>` : `<a href="#contact">${en ? 'the contact form' : 'טופס יצירת הקשר'}</a>`);
  const G = 'https://policies.google.com/privacy', H = 'https://vercel.com/legal/privacy-notice', CC = 'https://www.chess.com/legal/privacy';
  global.LEGAL = {
    date: '2027-01-01',
    en: {
      updated: 'Last updated:', privacy: 'Privacy', terms: 'Terms of use', contact: 'Feedback and contact',
      agree: (p, t) => `I am 13 or older, and if I am under 18, my parent or guardian agrees. I accept the ${t} and have read the ${p} page.`,
      tryAgree: (p, t) => `By continuing you confirm that you are 13 or older and accept the ${t} and the ${p} page.`,
      P: [
        ['In short', 'We keep only what the site needs to work. We show no ads, use no tracking tools and do not sell information. You can delete your account at any time.'],
        ['Who runs the site', `ChessRetry is run by a small independent team in Israel. To contact us: ${c(1)}.`],
        ['What we store', 'Your email address, your Chess.com username, and the date your account was created and your last sign-in. Your password goes straight to Google, which runs our sign-in, and we cannot see it. Only the people who run the site can see your email and username, and we use them only to run your account. You do not have to give us these details, but an account cannot be created without them.'],
        ['Trying without an account', 'You can try a few puzzles with only a Chess.com username. The username, the puzzles and your answers then stay in your browser and are not sent to us. "Try another player" on the home page deletes them. If you create an account for the same player, they move into it.'],
        ['Your progress', 'So that your progress is the same on every device, we also save in your account: which puzzles you tried and solved and when, the positions you solved, your training streak, your favorites and the opening moves you learned. Only you can see it on the site. We use it for nothing else, and it is deleted with your account.'],
        ['Counting visits', 'We count how many visits, devices, returning devices, sign-ups and finished daily trainings the site has each day. We save only the totals, with no name, no IP address and nothing that identifies you. To avoid counting a device twice, and to know that it has been here before, your browser remembers the date of your last visit.'],
        ['What stays on your device', 'Your puzzles with their analysis, your settings, a copy of your progress, and a key that keeps you signed in. The puzzles include details from your public games, such as the name of your opponent, and moves you often repeat in the opening. Apart from the progress described above, this is saved in your browser and is not sent to us.'],
        ['Who receives information', `<b>Google Firebase</b> stores accounts, progress and the visit totals (${a(G, 'Google privacy policy')}). The database is in Europe, but Google may process sign-in details in other countries, including the United States. <b>Chess.com</b> receives the username you typed when your browser downloads your public games (${a(CC, 'their policy')}). <b>Vercel</b> hosts the site (${a(H, 'their policy')}). As with any site, all three can see your IP address.`],
        ['Messages to us', 'If you send a message through the contact form, we store your rating, what you wrote, the email you chose to leave and the time, and use them only to handle your message. Ask us and we will delete it.'],
        ['How long we keep it', 'Until you delete your account. The daily totals contain no personal details, so we keep them.'],
        ['Your rights', 'You can see and correct your username on the account page, and delete your account there. Deleting removes your email, username and progress from our database, and your puzzles from the device you delete it on. Google may keep backups for a limited time. You can also ask us what we hold about you, and complain to the privacy authority in your country.'],
        ['Children', 'The site is not meant for children under 13. If a child under 13 opened an account, contact us and we will delete it.'],
        ['Changes', 'If we change what we collect or who receives it, we will update this page and its date. We will announce an important change on the site before it takes effect.'],
      ],
      T: [
        ['The service', 'ChessRetry finds mistakes and missed chances in your public Chess.com games and turns them into puzzles. By creating an account, or by trying the site without one, you agree to these terms.'],
        ['Not part of Chess.com', 'ChessRetry is an independent project. It is not made, sponsored or endorsed by Chess.com. The name Chess.com belongs to its owner and appears here only to say where the games come from. When you use Chess.com, its own terms apply.'],
        ['Rights of others', `If you believe something on the site infringes your rights, or you are a player who does not want to be shown in it, write to us: ${c(1)}. We will check it and, where needed, fix or remove it.`],
        ['Who can use it', 'You must be at least 13. If you are under 18, you need the agreement of a parent or guardian.'],
        ['Your account', 'Use your own email and keep your password to yourself. Enter your own Chess.com username.'],
        ['Fair use', 'Do not try to break into the site, overload it or use it to harm others. We may close an account that does.'],
        ['Price', 'The site is free. If we ever add a paid plan, nobody will be charged without choosing it, and we will first publish the seller, the full price and how to cancel.'],
        ['Accuracy', 'The analysis is made by a computer on your device and can be wrong. Move grades are our own estimate and can differ from those on other sites. Do not use the site to get help during a game in progress.'],
        ['Responsibility', 'The site is offered as is. It may be unavailable, change or close. As far as the law allows, we are not responsible for indirect damage or for lost data. Nothing here limits rights that the law gives you and that cannot be waived.'],
        ['Software by others', `The analysis uses Stockfish.js 19.0.2, free software under the GPLv3 license: ${a('engine/Copying.txt', 'license')}, ${a('https://github.com/nmrugg/stockfish.js/tree/v19.0.2', 'source code')}. It comes without any warranty. The Heebo font is used under the ${a('fonts/OFL.txt', 'SIL Open Font License')}.`],
        ['Law and contact', `These terms are governed by the laws of Israel, without taking away consumer protections you have where you live. To contact us: ${c(1)}.`],
      ],
    },
    he: {
      updated: 'עודכן לאחרונה:', privacy: 'פרטיות', terms: 'תנאי שימוש', contact: 'חוות דעת ויצירת קשר',
      agree: (p, t) => `אני בן 13 או יותר, ואם אני מתחת לגיל 18, הורה או אפוטרופוס שלי מסכים. קראתי את עמוד ה${p} ואני מסכים ל${t}.`,
      tryAgree: (p, t) => `בלחיצה על הכפתור אתה מאשר שאתה בן 13 או יותר, ומסכים ל${t} ולעמוד ה${p}.`,
      P: [
        ['בקצרה', 'אנחנו שומרים רק מה שהאתר צריך כדי לעבוד. אין פרסומות, אין כלי מעקב, ואנחנו לא מוכרים מידע. אפשר למחוק את החשבון בכל רגע.'],
        ['מי מפעיל את האתר', `את ChessRetry מפעיל צוות קטן ועצמאי בישראל. ליצירת קשר: ${c(0)}.`],
        ['מה אנחנו שומרים', 'את כתובת המייל שלך, את שם המשתמש שלך ב-Chess.com, מתי נוצר החשבון ומתי התחברת לאחרונה. הסיסמה נשלחת ישר ל-Google, שמפעילה עבורנו את ההתחברות, ואנחנו לא יכולים לראות אותה. רק מי שמפעיל את האתר יכול לראות את המייל ואת שם המשתמש, ואנחנו משתמשים בהם רק כדי להפעיל את החשבון. אין חובה למסור את הפרטים האלה, אבל בלעדיהם אי אפשר ליצור חשבון.'],
        ['ניסיון בלי חשבון', 'אפשר לנסות כמה חידות רק עם שם משתמש של Chess.com. שם המשתמש, החידות והתשובות שלך נשארים אז בדפדפן ולא נשלחים אלינו. הכפתור "שחקן אחר" בדף הבית מוחק אותם. אם תיצור חשבון לאותו שחקן, הם יעברו אליו.'],
        ['ההתקדמות שלך', 'כדי שההתקדמות תהיה זהה בכל מכשיר, אנחנו שומרים בחשבון שלך גם: אילו חידות ניסית ופתרת ומתי, העמדות שפתרת, רצף האימונים, המועדפים ומהלכי הפתיחה שלמדת. באתר רק אתה רואה את זה. אנחנו לא משתמשים בזה לשום דבר אחר, וזה נמחק יחד עם החשבון.'],
        ['ספירת כניסות', 'אנחנו סופרים כמה כניסות, מכשירים, מכשירים שחזרו, הרשמות ואימונים יומיים שהסתיימו היו באתר בכל יום. נשמרים רק הסכומים, בלי שם, בלי כתובת IP ובלי שום דבר שמזהה אותך. כדי לא לספור מכשיר פעמיים, וכדי לדעת שהוא כבר היה כאן, הדפדפן שלך זוכר את תאריך הכניסה האחרונה.'],
        ['מה נשאר במכשיר שלך', 'החידות עם הניתוח שלהן, ההגדרות, עותק של ההתקדמות, וגם מפתח שמשאיר אותך מחובר. החידות כוללות פרטים מהמשחקים הציבוריים שלך, כמו שם היריב, ומהלכים שאתה חוזר עליהם בפתיחה. חוץ מההתקדמות שתוארה למעלה, כל זה נשמר בדפדפן ולא נשלח אלינו.'],
        ['מי מקבל מידע', `<b>Google Firebase</b> שומרת את החשבונות, את ההתקדמות ואת סכומי הכניסות (${a(G, 'מדיניות הפרטיות של Google')}). מסד הנתונים נמצא באירופה, אבל Google עשויה לעבד את פרטי ההתחברות גם במדינות אחרות, כולל ארצות הברית. <b>Chess.com</b> מקבלת את שם המשתמש שהקלדת כשהדפדפן שלך מוריד את המשחקים הציבוריים (${a(CC, 'המדיניות שלהם')}). <b>Vercel</b> מאחסנת את האתר (${a(H, 'המדיניות שלהם')}). כמו בכל אתר, שלוש החברות יכולות לראות את כתובת ה-IP שלך.`],
        ['הודעות אלינו', 'אם שלחת הודעה בטופס יצירת הקשר, אנחנו שומרים את הדירוג, את מה שכתבת, את המייל שבחרת להשאיר ואת השעה, ומשתמשים בהם רק כדי לטפל בפנייה. אפשר לבקש מאיתנו למחוק אותה.'],
        ['כמה זמן זה נשמר', 'עד שתמחק את החשבון. בסכומים היומיים אין פרטים אישיים, ולכן הם נשארים.'],
        ['הזכויות שלך', 'בעמוד החשבון אפשר לראות ולתקן את שם המשתמש, וגם למחוק את החשבון. המחיקה מסירה ממסד הנתונים שלנו את המייל, את שם המשתמש ואת ההתקדמות, ומהמכשיר שבו מחקת את החידות. ייתכן ש-Google תשמור גיבויים לזמן מוגבל. אפשר גם לבקש מאיתנו לדעת איזה מידע יש לנו עליך, ולהתלונן ברשות להגנת הפרטיות.'],
        ['ילדים', 'האתר לא מיועד לילדים מתחת לגיל 13. אם ילד מתחת לגיל 13 פתח חשבון, פנו אלינו ונמחק אותו.'],
        ['שינויים', 'אם נשנה מה אנחנו אוספים או מי מקבל את המידע, נעדכן את העמוד ואת התאריך. על שינוי חשוב נודיע באתר לפני שהוא נכנס לתוקף.'],
      ],
      T: [
        ['השירות', 'ChessRetry מוצא טעויות והזדמנויות שפספסת במשחקים הציבוריים שלך ב-Chess.com והופך אותן לחידות. יצירת חשבון, או ניסיון של האתר בלי חשבון, הם הסכמה לתנאים האלה.'],
        ['לא חלק מ-Chess.com', 'ChessRetry הוא פרויקט עצמאי. הוא לא נוצר על ידי Chess.com, לא בחסותה ולא באישורה. השם Chess.com שייך לבעליו ומופיע כאן רק כדי להסביר מאיפה מגיעים המשחקים. על השימוש ב-Chess.com חלים התנאים שלה.'],
        ['זכויות של אחרים', `אם לדעתך משהו באתר פוגע בזכויות שלך, או אם אתה שחקן שלא רוצה להופיע בו, כתוב לנו: ${c(0)}. נבדוק, ואם צריך נתקן או נסיר.`],
        ['מי יכול להשתמש', 'מגיל 13 ומעלה. מתחת לגיל 18 צריך הסכמה של הורה או אפוטרופוס.'],
        ['החשבון שלך', 'השתמש במייל שלך ואל תמסור את הסיסמה לאחרים. הקלד את שם המשתמש שלך ב-Chess.com, ולא של מישהו אחר.'],
        ['שימוש הוגן', 'אסור לנסות לפרוץ לאתר, להעמיס עליו או לפגוע דרכו באחרים. אנחנו יכולים לסגור חשבון שעושה את זה.'],
        ['מחיר', 'האתר חינמי. אם נוסיף פעם תוכנית בתשלום, אף אחד לא יחויב בלי שבחר בה, ולפני כן נפרסם מי המוכר, מה המחיר המלא ואיך מבטלים.'],
        ['דיוק', 'את הניתוח עושה מחשב במכשיר שלך, והוא יכול לטעות. סיווג המהלכים הוא הערכה שלנו ויכול להיות שונה מאתרים אחרים. אסור להשתמש באתר כדי לקבל עזרה באמצע משחק.'],
        ['אחריות', 'האתר ניתן כמו שהוא. הוא יכול ליפול, להשתנות או להיסגר. ככל שהחוק מתיר, אנחנו לא אחראים לנזק עקיף או לאובדן מידע. שום דבר כאן לא מגביל זכויות שהחוק נותן לך ושאי אפשר לוותר עליהן.'],
        ['תוכנות של אחרים', `הניתוח נעשה עם Stockfish.js 19.0.2, תוכנה חופשית ברישיון GPLv3: ${a('engine/Copying.txt', 'הרישיון')}, ${a('https://github.com/nmrugg/stockfish.js/tree/v19.0.2', 'קוד המקור')}. היא ניתנת בלי שום אחריות. הגופן Heebo נמצא בשימוש לפי ${a('fonts/OFL.txt', 'SIL Open Font License')}.`],
        ['הדין ויצירת קשר', `על התנאים חל הדין הישראלי, בלי לפגוע בהגנות שיש לצרכן במקום שבו הוא גר. ליצירת קשר: ${c(0)}.`],
      ],
    },
  };
})(window);
