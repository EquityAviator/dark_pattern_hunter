/**
 * Visible text of the lab shop's planted patterns, per language.
 *
 * Shop chrome stays in English (as on most Pakistani shops); the persuasive
 * copy, which is what a detector has to read, comes in English, Urdu or
 * Roman Urdu. Every string here can be a ground-truth anchor, so it must be
 * rendered exactly as written.
 */
import type { LabLang } from '../../../packages/eval/src/truth.ts'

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

export function strings(lang: LabLang): LabStrings {
	return lang === 'ur' ? UR : lang === 'roman' ? ROMAN : EN
}
