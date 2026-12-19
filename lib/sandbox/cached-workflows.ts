export type WorkflowId = "booking" | "reminder" | "followup" | "broadcast";

export type DemoLanguageId =
  | "en-IN"
  | "hi-IN"
  | "hinglish"
  | "bn-IN"
  | "ta-IN"
  | "te-IN"
  | "kn-IN"
  | "ml-IN"
  | "mr-IN"
  | "gu-IN";

export interface DemoLanguageOption {
  id: DemoLanguageId;
  shortLabel: string;
  label: string;
  nativeLabel: string;
  sarvamCode: string;
}

export const DEMO_LANGUAGES: DemoLanguageOption[] = [
  { id: "en-IN", shortLabel: "EN", label: "English (India)", nativeLabel: "English", sarvamCode: "en-IN" },
  { id: "hi-IN", shortLabel: "HI", label: "Hindi", nativeLabel: "हिन्दी", sarvamCode: "hi-IN" },
  { id: "hinglish", shortLabel: "HN", label: "Hinglish", nativeLabel: "Hinglish", sarvamCode: "hi-IN" },
  { id: "bn-IN", shortLabel: "BN", label: "Bengali", nativeLabel: "বাংলা", sarvamCode: "bn-IN" },
  { id: "ta-IN", shortLabel: "TA", label: "Tamil", nativeLabel: "தமிழ்", sarvamCode: "ta-IN" },
  { id: "te-IN", shortLabel: "TE", label: "Telugu", nativeLabel: "తెలుగు", sarvamCode: "te-IN" },
  { id: "kn-IN", shortLabel: "KN", label: "Kannada", nativeLabel: "ಕನ್ನಡ", sarvamCode: "kn-IN" },
  { id: "ml-IN", shortLabel: "ML", label: "Malayalam", nativeLabel: "മലയാളം", sarvamCode: "ml-IN" },
  { id: "mr-IN", shortLabel: "MR", label: "Marathi", nativeLabel: "मराठी", sarvamCode: "mr-IN" },
  { id: "gu-IN", shortLabel: "GU", label: "Gujarati", nativeLabel: "ગુજરાતી", sarvamCode: "gu-IN" },
];

export interface WorkflowStepBadge {
  time: string;
  label: string;
  channel: string;
}

export interface WorkflowDefinition {
  id: WorkflowId;
  title: string;
  shortTitle: string;
  tagline: string;
  outcomeBadge: string;
  steps: WorkflowStepBadge[];
  scripts: Record<DemoLanguageId, string>;
}

export const WORKFLOW_DEFINITIONS: Record<WorkflowId, WorkflowDefinition> = {
  booking: {
    id: "booking",
    title: "Inbound Booking Workflow",
    shortTitle: "Booking",
    tagline: "Answers under 0.6s, checks live doctor roster, locks Token #14 & fires WhatsApp Care Pass.",
    outcomeBadge: "0 Missed Calls · Instant Slot Lock",
    steps: [
      { time: "0.4s", label: "Attended by Myna", channel: "Voice" },
      { time: "3.2s", label: "Dr. Sengupta 11:30 AM Free", channel: "Roster" },
      { time: "8.1s", label: "Token #14 + Care Pass Sent", channel: "WhatsApp" },
    ],
    scripts: {
      "en-IN": "Hello! I am Myna, Synthycon's own language model calling from Aurelia Medicity. Dr. Aarav Sengupta has an opening tomorrow at 11:30 AM. Your token number 14 is locked, and your WhatsApp Care Pass with directions is arriving now.",
      "hi-IN": "नमस्ते! मैं मायना बोल रही हूँ, सिंथिकॉन के अपने भाषा मॉडल पर ऑरेलिया मेडिसिटी से। डॉक्टर आरव सेनगुप्ता का अपॉइंटमेंट कल सुबह 11:30 बजे कन्फर्म हो गया है। टोकन नंबर 14 और व्हाट्सऐप केयर पास भेज दिया गया है।",
      hinglish: "Namaste! Main Myna bol rahi hoon, Synthycon ke own language engine se Aurelia Medicity desk par. Kal 11:30 AM par Dr. Aarav Sengupta ke saath aapka Token 14 confirm ho gaya hai, aur WhatsApp Care Pass turant bhej diya hai.",
      "bn-IN": "নমস্কার! আমি ময়না বলছি, সিন্থিকনের নিজস্ব ল্যাঙ্গুয়েজ মডেল থেকে অরেলিয়া মেডিসিটির ডেস্কে। আগামীকাল সকাল ১১:৩০-এ ডক্টর আরভ সেনগুপ্তের সাথে আপনার টোকেন ১৪ বুক হয়ে গেছে, আর হোয়াটসঅ্যাপ কেয়ার পাস পাঠানো হয়েছে।",
      "ta-IN": "வணக்கம்! நான் மைனா பேசுகிறேன், சின்திகானின் சொந்த மொழி மாதிரி மூலம் அவுரேலியா மெடிசிட்டியிலிருந்து. நாளை காலை 11:30 மணிக்கு டாக்டர் ஆரவ் செங்குப்தாவுடன் உங்கள் டோக்கன் 14 உறுதி செய்யப்பட்டது.",
      "te-IN": "నమస్కారం! నేను మైనా మాట్లాడుతున్నాను, సింథికాన్ స్వంత లాంగ్వేజ్ మోడల్ ద్వారా ఆరేలియా మెడిసిటీ నుండి. రేపు ఉదయం 11:30 గంటలకు డాక్టర్ ఆరవ్ సేన్‌గుప్తాతో మీ టోకెన్ 14 ఖరారైంది.",
      "kn-IN": "ನಮಸ್ಕಾರ! ನಾನು ಮೈನಾ ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ, ಸಿಂಥಿಕಾನ್‌ನ ಸ್ವಂತ ಭಾಷಾ ಮಾದರಿಯಿಂದ ಆರೇಲಿಯಾ ಮೆಡಿಸಿಟಿಯಿಂದ. ನಾಳೆ ಬೆಳಗ್ಗೆ 11:30ಕ್ಕೆ ಡಾ. ಆರವ್ ಸೇನ್‌ಗುಪ್ತಾ ಅವರೊಂದಿಗೆ ನಿಮ್ಮ ಟೋಕನ್ 14 ಬುಕ್ ಆಗಿದೆ.",
      "ml-IN": "നമസ്കാരം! ഞാൻ മൈനയാണ്, സിന്തിക്കോണിന്റെ സ്വന്തം ലാംഗ്വേജ് മോഡലിൽ നിന്ന് ഒറീലിയ മെഡിസിറ്റിയിൽ നിന്നാണ് വിളിക്കുന്നത്. നാളെ രാവിലെ 11:30-ന് ടോക്കൺ 14 ഉറപ്പാക്കി.",
      "mr-IN": "नमस्कार! मी मैना बोलतेय, सिंथिकॉनच्या स्वतःच्या भाषा मॉडेलवरून ऑरेलिया मेडिसिटीमधून. उद्या सकाळी ११:३० वाजता डॉ. आरव सेनगुप्ता यांच्यासोबत तुमचा टोकन १४ निश्चित झाला आहे.",
      "gu-IN": "નમસ્તે! હું મૈના બોલું છું, સિન્થિકોનના પોતાના ભાષા મોડલ પરથી ઓરેલિયા મેડિસિટીથી. આવતીકાલે સવારે ૧૧:૩૦ વાગ્યે ડૉ. આરવ સેનગુપ્તા સાથે તમારો ટોકન ૧૪ કન્ફર્મ થયો છે.",
    },
  },
  reminder: {
    id: "reminder",
    title: "24h & 2h Reminder Workflow",
    shortTitle: "Reminder",
    tagline: "Automated OPD sitting & pill adherence alerts with 1-tap confirm or reschedule.",
    outcomeBadge: "Cuts No-Shows up to 40%",
    steps: [
      { time: "T-2h", label: "Morning Sitting Alert", channel: "Voice" },
      { time: "DTMF 1", label: "Arrival Confirmed", channel: "CRM Queue" },
      { time: "08:00", label: "Dose Alarm Synced", channel: "Care Pass" },
    ],
    scripts: {
      "en-IN": "Good morning! This is Myna from Aurelia Medicity. You have an OPD visit with Dr. Aarav Sengupta today at 11:30 AM, and your morning dose reminder is active. Press 1 to confirm arrival, or 2 to reschedule instantly.",
      "hi-IN": "सुप्रभात! मैं मायना हूँ, ऑरेलिया मेडिसिटी से। आज सुबह 11:30 बजे डॉक्टर आरव सेनगुप्ता के साथ आपकी विज़िट है। कन्फर्म करने के लिए 1 दबाएं, या समय बदलने के लिए 2 दबाएं।",
      hinglish: "Good morning! Aurelia Medicity se Myna bol rahi hoon. Aaj 11:30 AM par Dr. Sengupta ka sitting slot aur aapka morning pill alarm active hai. Confirm karne ke liye 1 press karein, ya reschedule ke liye 2.",
      "bn-IN": "সুপ্রভাত! অরেলিয়া মেডিসিটি থেকে আমি ময়না বলছি। আজ সকাল ১১:৩০-এ ডক্টর আরভ সেনগুপ্তের সাথে আপনার অ্যাপয়েন্টমেন্ট রয়েছে। কনফার্ম করতে ১ চাপুন, অথবা সময় বদলাতে ২ চাপুন।",
      "ta-IN": "காலை வணக்கம்! அவுரேலியா மெடிசிட்டியிலிருந்து மைனா பேசுகிறேன். இன்று காலை 11:30 மணிக்கு டாக்டர் செங்குப்தாவுடன் உங்கள் சந்திப்பு உள்ளது. உறுதிப்படுத்த 1 ஐ அழுத்தவும்.",
      "te-IN": "శుభోదయం! ఆరేలియా మెడిసిటీ నుండి మైనా మాట్లాడుతున్నాను. ఈరోజు ఉదయం 11:30 గంటలకు డాక్టర్ సేన్‌గుప్తాతో మీ అపాయింట్‌మెంట్ ఉంది. నిర్ధారించడానికి 1 నొక్కండి.",
      "kn-IN": "ಶುಭೋದಯ! ಆರೇಲಿಯಾ ಮೆಡಿಸಿಟಿಯಿಂದ ಮೈನಾ ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ. ಇಂದು ಬೆಳಗ್ಗೆ 11:30ಕ್ಕೆ ಡಾ. ಸೇನ್‌ಗುಪ್ತಾ ಅವರ ಭೇಟಿ ಇದೆ. ಖಚಿತಪಡಿಸಲು 1 ಒತ್ತಿರಿ.",
      "ml-IN": "ശുഭദിനം! ഒറീലിയ മെഡിസിറ്റിയിൽ നിന്ന് മൈനയാണ്. ഇന്ന് രാവിലെ 11:30-ന് ഡോ. സെൻഗുപ്തയുമായുള്ള സന്ദർശനം സ്ഥിരീകരിക്കാൻ 1 അമർത്തുക.",
      "mr-IN": "सुप्रभात! ऑरेलिया मेडिसिटीमधून मी मैना बोलतेय. आज सकाळी ११:३० वाजता डॉ. सेनगुप्ता यांची भेट आहे. पुष्टी करण्यासाठी १ दाबा, किंवा वेळ बदलण्यासाठी २ दाबा.",
      "gu-IN": "સુપ્રભાત! ઓરેલિયા મેડિસિટીથી હું મૈના બોલું છું. આજે સવારે ૧૧:૩૦ વાગ્યે ડૉ. સેનગુપ્તા સાથે તમારી મુલાકાત છે. કન્ફર્મ કરવા માટે ૧ દબાવો.",
    },
  },
  followup: {
    id: "followup",
    title: "Post-Visit Follow-Up & Reviews",
    shortTitle: "Follow-Up",
    tagline: "Checks patient recovery the next day, escalates concerns & turns happy visits into 5★ reviews.",
    outcomeBadge: "2.1x Profile-to-Call Lift",
    steps: [
      { time: "Day +1", label: "Myna Care Check-in", channel: "Voice" },
      { time: "Triage", label: "Satisfied vs Desk Callback", channel: "Sentiment" },
      { time: "WhatsApp", label: "5★ Google Review Sent", channel: "Growth" },
    ],
    scripts: {
      "en-IN": "Hello from Aurelia Medicity, this is Myna checking in after yesterday's consultation with Dr. Sengupta. If you are recovering smoothly, tap the 5-star review link on WhatsApp, or tell me if you need a priority callback.",
      "hi-IN": "नमस्ते, ऑरेलिया मेडिसिटी से मैं मायना आपकी कल की विज़िट के बाद हालचाल पूछ रही हूँ। अगर आपकी सेहत में सुधार है, तो व्हाट्सऐप पर अपना फीडबैक दें या डॉक्टर कॉलबैक के लिए बोलें।",
      hinglish: "Hello! Main Myna hoon Aurelia Medicity se, kal ke consultation ke baad aapka follow-up check kar rahi hoon. Agar aap satisfied hain toh WhatsApp par quick review share karein, ya koi issue ho toh turant batayein.",
      "bn-IN": "নমস্কার, গতকালের ডাক্তার দেখানোর পর আপনার শারীরিক অবস্থার খোঁজ নিতে ময়না ফোন করেছি। সব ঠিক থাকলে হোয়াটসঅ্যাপে আপনার মতামত জানান, আর কোনো সমস্যা হলে এখনই বলুন।",
      "ta-IN": "வணக்கம்! நேற்றைய மருத்துவ ஆலோசனைக்குப் பிறகு உங்கள் நலனை விசாரிக்க மைனா அழைக்கிறேன். திருப்தியாக இருந்தால் வாட்ஸ்அப்பில் உங்கள் கருத்தைப் பகிரவும்.",
      "te-IN": "నమస్కారం! నిన్నటి డాక్టర్ సంప్రదింపు తర్వాత మీ ఆరోగ్యం గురించి తెలుసుకోవడానికి మైనా కాల్ చేస్తున్నాను. అంతా బాగుంటే వాట్సాప్‌లో మీ ఫీడ్‌బ్యాక్ ఇవ్వండి.",
      "kn-IN": "ನಮಸ್ಕಾರ! ನಿನ್ನೆಯ ವೈದ್ಯಕೀಯ ಭೇಟಿಯ ನಂತರ ನಿಮ್ಮ ಆರೋಗ್ಯ ವಿಚಾರಿಸಲು ಮೈನಾ ಕರೆ ಮಾಡುತ್ತಿದ್ದೇನೆ. ದಯವಿಟ್ಟು ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಅಭಿಪ್ರಾಯ ಹಂಚಿಕೊಳ್ಳಿ.",
      "ml-IN": "നമസ്കാരം! ഇന്നലത്തെ പരിശോധനയ്ക്ക് ശേഷം നിങ്ങളുടെ സുഖവിവരങ്ങൾ അന്വേഷിക്കാൻ മൈന വിളിക്കുകയാണ്. വാട്ട്‌സ്ആപ്പിൽ നിങ്ങളുടെ അഭിപ്രായം രേഖപ്പെടുത്തുക.",
      "mr-IN": "नमस्कार! कालच्या तपासणीनंतर तुमची तब्येत कशी आहे हे विचारण्यासाठी मैना कॉल करत आहे. सर्व काही ठीक असल्यास व्हॉट्सॲपवर तुमचा अनुभव शेअर करा.",
      "gu-IN": "નમસ્તે! ગઈકાલની મુલાકાત પછી તમારી તબિયત પૂછવા માટે મૈના કોલ કરી રહી છે. કૃપા કરીને વોટ્સએપ પર તમારો પ્રતિભાવ આપો.",
    },
  },
  broadcast: {
    id: "broadcast",
    title: "Consent-Safe Recall Broadcast",
    shortTitle: "Broadcast",
    tagline: "Re-engages lapsed 90-day patients & health-camp lists with zero spam and instant token booking.",
    outcomeBadge: "Reactivate Lapsed Patients",
    steps: [
      { time: "Audience", label: "Consented 90d Patient List", channel: "CRM Filter" },
      { time: "Voice", label: "Regional Myna Screening Invite", channel: "Broadcast" },
      { time: "Press 1", label: "Priority Token Confirmed", channel: "WhatsApp" },
    ],
    scripts: {
      "en-IN": "Greetings from Aurelia Medicity! Myna here with a priority preventive diabetes and dental screening invite for returning patients this Sunday. Press 1 on your keypad to reserve a complimentary token on WhatsApp.",
      "hi-IN": "ऑरेलिया मेडिसिटी से नमस्कार! मैं मायना आपके लिए इस रविवार निशुल्क प्रिवेंटिव हेल्थ चेकअप कैंप की सूचना लायी हूँ। व्हाट्सऐप पर टोकन बुक करने के लिए 1 दबाएं।",
      hinglish: "Namaste! Main Myna, Aurelia Medicity se ek special preventive screening camp ki update de rahi hoon is Sunday ke liye. Apna priority slot WhatsApp par lock karne ke liye bas 1 press karein.",
      "bn-IN": "অরেলিয়া মেডিসিটি থেকে নমস্কার! আমি ময়না বলছি, এই রবিবার আমাদের প্রিভেন্টিভ হেলথ ক্যাম্পে আপনার প্রায়োরিটি টোকেন বুক করতে ফোনে ১ চাপুন।",
      "ta-IN": "அவுரேலியா மெடிசிட்டியிலிருந்து வணக்கம்! இந்த ஞாயிறு நடைபெறும் சிறப்பு மருத்துவ முகாமில் முன்னுரிமை டோக்கன் பெற 1 ஐ அழுத்தவும்.",
      "te-IN": "ఆరేలియా మెడిసిటీ నుండి నమస్కారం! ఈ ఆదివారం జరిగే ప్రివెంటివ్ హెల్త్ క్యాంప్‌లో ప్రాధాన్యత టోకెన్ పొందడానికి 1 నొక్కండి.",
      "kn-IN": "ಆರೇಲಿಯಾ ಮೆಡಿಸಿಟಿಯಿಂದ ನಮಸ್ಕಾರ! ಈ ಭಾನುವಾರದ ಆರೋಗ್ಯ ತಪಾಸಣೆ ಶಿಬಿರದಲ್ಲಿ ಟೋಕನ್ ಕಾಯ್ದಿರಿಸಲು 1 ಒತ್ತಿರಿ.",
      "ml-IN": "ഒറീലിയ മെഡിസിറ്റിയിൽ നിന്ന് നമസ്കാരം! ഈ ഞായറാഴ്ചത്തെ ആരോഗ്യ ക്യാമ്പിൽ ടോക്കൺ ബുക്ക് ചെയ്യാൻ 1 അമർത്തുക.",
      "mr-IN": "ऑरेलिया मेडिसिटीकडून नमस्कार! या रविवारी होणाऱ्या आरोग्य तपासणी शिबिरासाठी प्राधान्य टोकन आरक्षित करण्यासाठी १ दाबा.",
      "gu-IN": "ઓરેલિયા મેડિસિટી તરફથી નમસ્તે! આ રવિવારના આરોગ્ય તપાસ કેમ્પમાં ટોકન બુક કરવા માટે ૧ દબાવો.",
    },
  },
};

export const WORKFLOW_ORDER: WorkflowId[] = ["booking", "reminder", "followup", "broadcast"];

export function getCachedDemoAudioUrl(workflow: WorkflowId, language: DemoLanguageId): string {
  return `/audio/demos/${workflow}-${language}.mp3`;
}
