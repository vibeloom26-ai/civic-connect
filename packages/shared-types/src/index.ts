export const roles = [
  "citizen",
  "field_worker",
  "department_officer",
  "department_head",
  "ward_secretariat",
  "corporator",
  "mayor",
  "commissioner",
  "technical_admin",
] as const;
export type Role = (typeof roles)[number];
export interface ApiResult<T> {
  data: T;
  requestId: string;
}
export interface Health {
  status: "up";
}
export interface Session {
  userId: string;
  roles: Role[];
  expiresAt: string;
}
export const languages = { en: "English", te: "తెలుగు", hi: "हिन्दी" } as const;
export type Language = keyof typeof languages;
export const labels = {
  en: {
    home: "Project overview",
    system: "Connection",
    language: "Language",
    demo: "Corporator-assigned prototype",
    title: "Vijayawada Civic Connect",
    intro:
      "A resident reports a civic problem and can check whether the repair worked.",
    process: "How a report would move",
    oversight:
      "The corporator could follow overdue work in their ward. Residents could see privacy-reviewed updates in a local civic feed.",
    steps: [
      "A resident describes the problem and confirms its location.",
      "The responsible department receives the report and records its work.",
      "The resident reviews the evidence and confirms the repair or reopens the case.",
    ],
    scope:
      "This local prototype demonstrates grievance intake, scoped staff work and synthetic GIS routing. It is not an approved municipal service.",
    check: "Check connection",
    idle: "Check the local API connection.",
    loading: "Checking…",
    online: "The API is reachable.",
    offline: "The API is unreachable. Check your connection and try again.",
  },
  te: {
    home: "ప్రాజెక్టు పరిచయం",
    system: "కనెక్షన్",
    language: "భాష",
    demo: "కార్పొరేటర్ అప్పగించిన నమూనా",
    title: "విజయవాడ సివిక్ కనెక్ట్",
    intro:
      "నగర సమస్యను నివేదించిన వ్యక్తి మరమ్మతు పూర్తయిందో లేదో పరిశీలించవచ్చు.",
    process: "ఫిర్యాదు ఎలా పరిష్కారమవుతుంది",
    oversight:
      "కార్పొరేటర్ వార్డులో గడువు దాటిన పనులను పర్యవేక్షించవచ్చు. గోప్యతా సమీక్ష తర్వాత స్థానిక పనుల వివరాలను నివాసులు చూడవచ్చు.",
    steps: [
      "నివాసి సమస్యను వివరించి దాని ప్రదేశాన్ని నిర్ధారిస్తారు.",
      "బాధ్యత గల శాఖ ఫిర్యాదును స్వీకరించి చేసిన పనిని నమోదు చేస్తుంది.",
      "నివాసి ఆధారాలను పరిశీలించి పరిష్కారాన్ని ధృవీకరిస్తారు లేదా ఫిర్యాదును తిరిగి తెరుస్తారు.",
    ],
    scope:
      "ఈ స్థానిక నమూనాలో యాప్ పునాది చూడవచ్చు. ఫిర్యాదుల నమోదు తదుపరి దశలో వస్తుంది.",
    check: "కనెక్షన్ పరిశీలించండి",
    idle: "స్థానిక ఏపీఐ కనెక్షన్‌ను పరిశీలించండి.",
    loading: "పరిశీలిస్తున్నాం…",
    online: "ఏపీఐ అందుబాటులో ఉంది.",
    offline:
      "ఏపీఐ అందుబాటులో లేదు. కనెక్షన్‌ను పరిశీలించి మళ్లీ ప్రయత్నించండి.",
  },
  hi: {
    home: "परियोजना परिचय",
    system: "कनेक्शन",
    language: "भाषा",
    demo: "पार्षद द्वारा सौंपा गया प्रोटोटाइप",
    title: "विजयवाड़ा सिविक कनेक्ट",
    intro:
      "निवासी नगर की समस्या दर्ज कर सकते हैं और जाँच सकते हैं कि मरम्मत सफल हुई या नहीं।",
    process: "शिकायत की प्रस्तावित प्रक्रिया",
    oversight:
      "पार्षद अपने वार्ड में देरी से चल रहे कामों की जानकारी ले सकेंगे। गोपनीयता की समीक्षा के बाद निवासी स्थानीय कार्यों के अपडेट देख सकेंगे।",
    steps: [
      "निवासी समस्या का वर्णन करते हैं और स्थान की पुष्टि करते हैं।",
      "ज़िम्मेदार विभाग शिकायत प्राप्त करता है और अपने काम का विवरण दर्ज करता है।",
      "निवासी साक्ष्य देखते हैं और समाधान की पुष्टि करते हैं या मामला फिर खोलते हैं।",
    ],
    scope:
      "यह स्थानीय प्रोटोटाइप ऐप का आधार दिखाता है। शिकायत दर्ज करने की सुविधा अगले चरण के लिए प्रस्तावित है।",
    check: "कनेक्शन जाँचें",
    idle: "स्थानीय एपीआई कनेक्शन जाँचें।",
    loading: "जाँच जारी है…",
    online: "एपीआई उपलब्ध है।",
    offline: "एपीआई उपलब्ध नहीं है। कनेक्शन जाँचें और फिर प्रयास करें।",
  },
} as const;
