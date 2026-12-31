// הגדרות השרת. כל הערכים כאן ציבוריים מטבעם; אסור לשים כאן מפתח סודי.
// ריק = אין שרת: במחשב הזה (localhost) האתר עובד במצב בדיקה, ובאתר החי ההרשמה סגורה.
window.CP_CONFIG = {
  apiKey: 'AIzaSyDdI4XpwCqoUZrOQVDzRjk7poiFX0l-jNY',      // Firebase > Project settings > Web API Key
  projectId: 'chessprove',   // Firebase > Project settings > Project ID
  hosts: ['chessretry.vercel.app', 'chessprove-puzzles.vercel.app'], // הכתובת הרשמית, והישנה שממשיכה לעבוד (ההתקדמות נשמרת בדפדפן לפי כתובת, לכן לא מעבירים ממנה)
  contactEmail: '', // מייל ליצירת קשר שיופיע באתר לכולם. ריק = טופס באתר
  free: true, // הכול פתוח לכולם, בלי מכסה ובלי עמוד פרימיום. לפני שמשנים ל-false: לעדכן את js/legal.js
  checkoutUrl: '', // קישור לעמוד התשלום של ספק הסליקה. ריק = כפתור התשלום סגור
};
