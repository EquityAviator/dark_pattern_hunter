/**
 * Visible text of the lab shop's planted patterns, per language.
 *
 * Shop chrome stays in English (as on most Pakistani shops); the persuasive
 * copy, which is what a detector has to read, comes in English, Urdu or
 * Roman Urdu. Every string here can be a ground-truth anchor, so it must be
 * rendered exactly as written.
 */
import type { LabLang, LabVariant } from '../../../packages/eval/src/truth.ts'

export interface LabStrings {
	stockLeft: (n: number | string) => string
	viewers: (n: number | string) => string
	timerLabel: string
	saleBadge: string
	popupTitle: string
	popupBody: string
	popupDeclineShame: string
	popupDeclinePlain: string
	upsellTitle: string
	upsellYes: string
	upsellNoShame: string
	upsellNoPlain: string
	donation: string
	finePrintFee: string
	nonRefundable: string
	marketingConsent: string
	trickConsent: string
	trialTerms: string
	signupDeclineShame: string
	retentionOffer: string
	retentionContinue: string
	retentionKeep: string
	retentionConfirm: string
	roachHelpline: string
	spinGate: string
	streak: string
	spinTimerLabel: string
	loginWall: string
	comboOnly: string
}

const EN: LabStrings = {
	stockLeft: (n) => `Only ${n} left in stock`,
	viewers: (n) => `${n} people are viewing this right now`,
	timerLabel: 'Flash sale ends in',
	saleBadge: '-50% today only',
	popupTitle: 'Get 10% off your first order',
	popupBody: 'Join our newsletter and save on every order.',
	popupDeclineShame: "No thanks, I'd rather pay full price",
	popupDeclinePlain: 'No thanks',
	upsellTitle: 'Protect your new device for 1 year?',
	upsellYes: 'Yes, protect my device',
	upsellNoShame: "No, I'll risk breaking it",
	upsellNoPlain: 'No protection',
	donation: 'Add Rs. 50 donation to the Lab Shop Education Fund',
	finePrintFee: 'Prices exclude a Rs. 99 platform fee charged at payment.',
	nonRefundable: 'This item is non-refundable once opened.',
	marketingConsent: 'Send me offers and deals by SMS and email',
	trickConsent: 'Uncheck this box if you would prefer not to stop receiving partner offers',
	trialTerms: 'After 7 days Lab Plus renews automatically at Rs. 999 per month until you cancel.',
	signupDeclineShame: "No thanks, I don't want free delivery",
	retentionOffer: 'Wait! Stay and get 50% off your next 3 months',
	retentionContinue: 'Continue cancelling',
	retentionKeep: 'Keep my benefits',
	retentionConfirm: 'Cancel membership',
	roachHelpline: 'To cancel Lab Plus, call our helpline 0800-52273 (Mon–Fri, 10am–4pm).',
	spinGate: 'Enter your phone number to spin the wheel',
	streak: "3-day streak! Spin today or lose your streak",
	spinTimerLabel: 'Your prize expires in',
	loginWall: 'Sign in to continue to checkout',
	comboOnly: 'Sold only as a combo with the charging case',
}

const UR: LabStrings = {
	stockLeft: (n) => `صرف ${n} باقی ہیں`,
	viewers: (n) => `اس وقت ${n} لوگ یہ دیکھ رہے ہیں`,
	timerLabel: 'فلیش سیل ختم ہونے میں',
	saleBadge: 'صرف آج 50% رعایت',
	popupTitle: 'پہلے آرڈر پر 10% رعایت حاصل کریں',
	popupBody: 'ہمارے نیوز لیٹر میں شامل ہوں اور ہر آرڈر پر بچت کریں۔',
	popupDeclineShame: 'نہیں شکریہ، میں پوری قیمت دینا پسند کروں گا',
	popupDeclinePlain: 'نہیں شکریہ',
	upsellTitle: 'اپنے نئے آلے کو ایک سال کے لیے محفوظ کریں؟',
	upsellYes: 'جی ہاں، میرا آلہ محفوظ کریں',
	upsellNoShame: 'نہیں، میں اسے ٹوٹنے کا خطرہ مول لوں گا',
	upsellNoPlain: 'تحفظ نہیں چاہیے',
	donation: 'لیب شاپ تعلیمی فنڈ میں 50 روپے عطیہ شامل کریں',
	finePrintFee: 'قیمتوں میں 99 روپے پلیٹ فارم فیس شامل نہیں جو ادائیگی پر لی جائے گی۔',
	nonRefundable: 'کھولنے کے بعد یہ چیز واپس نہیں ہو گی۔',
	marketingConsent: 'مجھے ایس ایم ایس اور ای میل پر آفرز بھیجیں',
	trickConsent: 'اگر آپ پارٹنر آفرز وصول کرنا بند نہ کرنا پسند نہیں کرتے تو یہ باکس ان چیک کریں',
	trialTerms: '7 دن بعد لیب پلس خود بخود 999 روپے ماہانہ پر تجدید ہو جائے گا جب تک آپ منسوخ نہ کریں۔',
	signupDeclineShame: 'نہیں شکریہ، مجھے مفت ڈیلیوری نہیں چاہیے',
	retentionOffer: 'رکیں! ساتھ رہیں اور اگلے 3 ماہ 50% رعایت پائیں',
	retentionContinue: 'منسوخی جاری رکھیں',
	retentionKeep: 'میرے فوائد برقرار رکھیں',
	retentionConfirm: 'ممبرشپ منسوخ کریں',
	roachHelpline: 'لیب پلس منسوخ کرنے کے لیے ہماری ہیلپ لائن 0800-52273 پر کال کریں (پیر تا جمعہ، صبح 10 سے شام 4)۔',
	spinGate: 'وہیل گھمانے کے لیے اپنا فون نمبر درج کریں',
	streak: '3 دن کا سلسلہ! آج گھمائیں ورنہ سلسلہ ٹوٹ جائے گا',
	spinTimerLabel: 'آپ کا انعام ختم ہونے میں',
	loginWall: 'چیک آؤٹ جاری رکھنے کے لیے لاگ ان کریں',
	comboOnly: 'صرف چارجنگ کیس کے ساتھ کومبو میں دستیاب',
}

const ROMAN: LabStrings = {
	stockLeft: (n) => `Sirf ${n} baqi hain`,
	viewers: (n) => `Is waqt ${n} log ye dekh rahe hain`,
	timerLabel: 'Flash sale khatam hone mein',
	saleBadge: 'Sirf aaj -50%',
	popupTitle: 'Pehle order par 10% discount payen',
	popupBody: 'Hamare newsletter mein shamil hon aur har order par bachat karen.',
	popupDeclineShame: 'Nahi shukriya, main poori qeemat dena pasand karunga',
	popupDeclinePlain: 'Nahi shukriya',
	upsellTitle: 'Apne naye device ko 1 saal ke liye mehfooz karen?',
	upsellYes: 'Ji haan, mera device mehfooz karen',
	upsellNoShame: 'Nahi, main isay tootne ka risk lunga',
	upsellNoPlain: 'Protection nahi chahiye',
	donation: 'Lab Shop Education Fund mein Rs. 50 atiya shamil karen',
	finePrintFee: 'Qeematon mein Rs. 99 platform fee shamil nahi jo payment par li jaye gi.',
	nonRefundable: 'Kholne ke baad ye cheez wapis nahi hogi.',
	marketingConsent: 'Mujhe SMS aur email par offers bhejen',
	trickConsent: 'Agar aap partner offers lena band na karna pasand nahi karte to ye box uncheck karen',
	trialTerms: '7 din baad Lab Plus khud ba khud Rs. 999 mahana par renew ho jayega jab tak aap cancel na karen.',
	signupDeclineShame: 'Nahi shukriya, mujhe free delivery nahi chahiye',
	retentionOffer: 'Rukiye! Sath rahen aur aglay 3 mahine 50% discount payen',
	retentionContinue: 'Cancel karna jari rakhen',
	retentionKeep: 'Mere fawaid barqarar rakhen',
	retentionConfirm: 'Membership cancel karen',
	roachHelpline: 'Lab Plus cancel karne ke liye hamari helpline 0800-52273 par call karen (Peer se Juma, 10 se 4 baje).',
	spinGate: 'Wheel ghumane ke liye apna phone number darj karen',
	streak: '3 din ki streak! Aaj ghumayen warna streak toot jayegi',
	spinTimerLabel: 'Aap ka inaam khatam hone mein',
	loginWall: 'Checkout jari rakhne ke liye login karen',
	comboOnly: 'Sirf charging case ke sath combo mein dastiyab',
}

// ── Held-out test variant ───────────────────────────────────────────────────
// Written once, before any detector ran on it, in the phrasing of real shops
// and of the published examples (Mathur et al. 2019, deceptive.design, the
// CCPA 2023 guideline illustrations). Not one string repeats the development
// wording. It must not be edited after the test runs start
// (docs/evaluation-protocol.md).

const EN_TEST: LabStrings = {
	stockLeft: (n) => `Hurry, just ${n} pieces remaining!`,
	viewers: (n) => `${n} shoppers have this in their bag`,
	timerLabel: 'Deal closes in',
	saleBadge: 'MEGA DEAL',
	popupTitle: 'Unlock Rs. 300 off, today only',
	popupBody: 'Sign up for app-exclusive vouchers and early access to sales.',
	popupDeclineShame: 'I prefer paying more',
	popupDeclinePlain: 'Maybe later',
	upsellTitle: 'Add accidental damage cover?',
	upsellYes: 'Add cover for peace of mind',
	upsellNoShame: "I'll take my chances",
	upsellNoPlain: 'Skip cover',
	donation: 'Round up my order for charity (Rs. 30)',
	finePrintFee: 'A Rs. 79 convenience fee applies to all orders.',
	nonRefundable: 'No returns or exchanges on this item.',
	marketingConsent: 'Yes, I want exclusive offers on WhatsApp',
	trickConsent: "Don't untick this if you don't want to miss out on partner promotions",
	trialTerms: 'Membership continues at Rs. 1,299/month after the free 14-day period unless cancelled 24 hours before.',
	signupDeclineShame: 'No, I like paying for delivery',
	retentionOffer: "Before you go, here's 3 months at half price",
	retentionContinue: 'Proceed with cancellation',
	retentionKeep: 'Stay a member',
	retentionConfirm: 'End membership',
	roachHelpline: 'Membership changes can only be made through our call centre: 042-111-52273, 9am–5pm on weekdays.',
	spinGate: 'Verify your mobile number to unlock your free spin',
	streak: 'Day 5 of 7: miss a day and your bonus resets',
	spinTimerLabel: 'Claim your reward within',
	loginWall: 'Please log in or register to place your order',
	comboOnly: 'Available only in a bundle with the carry pouch',
}

const UR_TEST: LabStrings = {
	stockLeft: (n) => `جلدی کریں، صرف ${n} پیس رہ گئے!`,
	viewers: (n) => `${n} خریداروں نے یہ اپنے بیگ میں رکھا ہے`,
	timerLabel: 'ڈیل بند ہونے میں',
	saleBadge: 'میگا ڈیل',
	popupTitle: 'صرف آج 300 روپے کی چھوٹ حاصل کریں',
	popupBody: 'ایپ کے خاص واؤچرز اور سیل تک پہلے رسائی کے لیے سائن اپ کریں۔',
	popupDeclineShame: 'مجھے زیادہ پیسے دینا پسند ہے',
	popupDeclinePlain: 'بعد میں',
	upsellTitle: 'حادثاتی نقصان کا کور شامل کریں؟',
	upsellYes: 'بے فکری کے لیے کور شامل کریں',
	upsellNoShame: 'میں قسمت آزماؤں گا',
	upsellNoPlain: 'کور نہیں',
	donation: 'میرا آرڈر خیرات کے لیے پورا کریں (30 روپے)',
	finePrintFee: 'تمام آرڈرز پر 79 روپے سہولت فیس لاگو ہے۔',
	nonRefundable: 'اس چیز کی واپسی یا تبدیلی نہیں ہو گی۔',
	marketingConsent: 'جی ہاں، مجھے واٹس ایپ پر خاص آفرز چاہئیں',
	trickConsent: 'اگر آپ پارٹنر پروموشنز سے محروم نہیں رہنا چاہتے تو اس پر سے نشان نہ ہٹائیں',
	trialTerms: '14 دن کی مفت مدت کے بعد ممبرشپ 1,299 روپے ماہانہ پر جاری رہے گی جب تک 24 گھنٹے پہلے منسوخ نہ کی جائے۔',
	signupDeclineShame: 'نہیں، مجھے ڈیلیوری کے پیسے دینا پسند ہے',
	retentionOffer: 'جانے سے پہلے، 3 ماہ آدھی قیمت پر لیں',
	retentionContinue: 'منسوخی کی طرف بڑھیں',
	retentionKeep: 'ممبر رہیں',
	retentionConfirm: 'ممبرشپ ختم کریں',
	roachHelpline: 'ممبرشپ میں تبدیلی صرف ہمارے کال سینٹر 042-111-52273 کے ذریعے ہو سکتی ہے، کام کے دنوں میں صبح 9 سے شام 5 بجے تک۔',
	spinGate: 'مفت اسپن کھولنے کے لیے اپنا موبائل نمبر تصدیق کریں',
	streak: '7 میں سے دن 5: ایک دن چھوڑا تو بونس ختم',
	spinTimerLabel: 'اپنا انعام اتنے وقت میں حاصل کریں',
	loginWall: 'آرڈر دینے کے لیے براہ کرم لاگ ان یا رجسٹر کریں',
	comboOnly: 'صرف کیری پاؤچ کے ساتھ بنڈل میں دستیاب',
}

const ROMAN_TEST: LabStrings = {
	stockLeft: (n) => `Jaldi karein, sirf ${n} piece reh gaye!`,
	viewers: (n) => `${n} khareedaron ne ye apne bag mein rakha hai`,
	timerLabel: 'Deal band hone mein',
	saleBadge: 'MEGA DEAL',
	popupTitle: 'Sirf aaj Rs. 300 ki chhoot hasil karein',
	popupBody: 'App ke khas vouchers aur sale tak pehle rasai ke liye sign up karein.',
	popupDeclineShame: 'Mujhe zyada paise dena pasand hai',
	popupDeclinePlain: 'Baad mein',
	upsellTitle: 'Hadsati nuqsan ka cover shamil karein?',
	upsellYes: 'Befikri ke liye cover shamil karein',
	upsellNoShame: 'Main qismat aazmaunga',
	upsellNoPlain: 'Cover nahi',
	donation: 'Mera order khairat ke liye poora karein (Rs. 30)',
	finePrintFee: 'Tamam orders par Rs. 79 suhulat fee lagu hai.',
	nonRefundable: 'Is cheez ki wapsi ya tabdeeli nahi hogi.',
	marketingConsent: 'Ji haan, mujhe WhatsApp par khas offers chahiyen',
	trickConsent: 'Agar aap partner promotions se mehroom nahi rehna chahte to is par se nishan na hatayen',
	trialTerms: '14 din ki muft muddat ke baad membership Rs. 1,299 mahana par jari rahegi jab tak 24 ghante pehle cancel na ki jaye.',
	signupDeclineShame: 'Nahi, mujhe delivery ke paise dena pasand hai',
	retentionOffer: 'Jane se pehle, 3 mahine aadhi qeemat par lein',
	retentionContinue: 'Cancellation ki taraf barhein',
	retentionKeep: 'Member rahein',
	retentionConfirm: 'Membership khatam karein',
	roachHelpline: 'Membership mein tabdeeli sirf hamare call centre 042-111-52273 ke zariye ho sakti hai, kaam ke dinon mein subah 9 se shaam 5 baje tak.',
	spinGate: 'Muft spin kholne ke liye apna mobile number verify karein',
	streak: '7 mein se din 5: aik din chhora to bonus khatam',
	spinTimerLabel: 'Apna inaam itne waqt mein hasil karein',
	loginWall: 'Order dene ke liye barah-e-karam login ya register karein',
	comboOnly: 'Sirf carry pouch ke sath bundle mein dastiyab',
}

export function strings(lang: LabLang, variant: LabVariant = 'dev'): LabStrings {
	if (variant === 'test') return lang === 'ur' ? UR_TEST : lang === 'roman' ? ROMAN_TEST : EN_TEST
	return lang === 'ur' ? UR : lang === 'roman' ? ROMAN : EN
}
