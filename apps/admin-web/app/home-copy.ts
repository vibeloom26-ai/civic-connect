import type { Language } from "@vcc/shared-types";

export const homeCopy: Record<
  Language,
  {
    operations: string;
    connection: string;
    caveat: string;
    caseJourney: string;
    localPrototype: string;
    residentReport: string;
    verifiedOutcome: string;
    history: string;
    currentDemo: string;
    clearerPath: string;
    oneWorkflow: string;
    citizen: string;
    reportTitle: string;
    reportText: string;
    routing: string;
    routeTitle: string;
    routeText: string;
    accountability: string;
    closeTitle: string;
    closeText: string;
    roleOversight: string;
    boundary: string;
    boundaryText: string;
  }
> = {
  en: {
    operations: "Open operations",
    connection: "Check local system",
    caveat:
      "Synthetic training data · Corporator-assigned prototype · No municipal endorsement",
    caseJourney: "CASE JOURNEY",
    localPrototype: "LOCAL PROTOTYPE",
    residentReport: "RESIDENT REPORT",
    verifiedOutcome: "From a problem to a verified outcome",
    history: "Every change stays in the case history",
    currentDemo: "CURRENT DEMONSTRATION",
    clearerPath: "A clearer path for every report",
    oneWorkflow:
      "One prototype workflow connects citizen intake, scoped staff work and resident verification.",
    citizen: "01 · CITIZEN",
    reportTitle: "Report with context",
    reportText:
      "Choose a category and issue location, add details or evidence, then review before submitting.",
    routing: "02 · ROUTING",
    routeTitle: "Know who owns it",
    routeText:
      "Versioned training boundaries and approved rules assign clear matches. Uncertain cases reach manual review.",
    accountability: "03 · ACCOUNTABILITY",
    closeTitle: "Close the loop",
    closeText:
      "Staff record work and evidence. Residents can confirm the result or reopen the case.",
    roleOversight: "ROLE-BASED OVERSIGHT",
    boundary: "Prototype boundary",
    boundaryText:
      "Current maps and people are synthetic. Official 86-ward boundaries and department jurisdictions can be imported after verification and authorization.",
  },
  te: {
    operations: "కార్యాచరణ తెరవండి",
    connection: "స్థానిక వ్యవస్థను తనిఖీ చేయండి",
    caveat:
      "కల్పిత శిక్షణ డేటా · కార్పొరేటర్ అప్పగించిన నమూనా · మునిసిపల్ ఆమోదం లేదు",
    caseJourney: "ఫిర్యాదు ప్రయాణం",
    localPrototype: "స్థానిక నమూనా",
    residentReport: "నివాసి ఫిర్యాదు",
    verifiedOutcome: "సమస్య నుంచి ధృవీకరించిన పరిష్కారం వరకు",
    history: "ప్రతి మార్పు ఫిర్యాదు చరిత్రలో ఉంటుంది",
    currentDemo: "ప్రస్తుత ప్రదర్శన",
    clearerPath: "ప్రతి ఫిర్యాదుకు స్పష్టమైన మార్గం",
    oneWorkflow:
      "ఈ నమూనాలో నివాసి ఫిర్యాదు, సిబ్బంది పని, నివాసి ధృవీకరణ ఒకే ప్రవాహంలో ఉంటాయి.",
    citizen: "01 · నివాసి",
    reportTitle: "వివరాలతో నివేదించండి",
    reportText:
      "వర్గం, సమస్య స్థలం, వివరాలు లేదా ఆధారాన్ని ఎంచుకుని పంపే ముందు సమీక్షించండి.",
    routing: "02 · కేటాయింపు",
    routeTitle: "బాధ్యత ఎవరిదో తెలుసుకోండి",
    routeText:
      "శిక్షణ సరిహద్దులు, ఆమోదించిన నియమాలు స్పష్టమైన ఫిర్యాదులను కేటాయిస్తాయి. అనిశ్చితి ఉంటే మానవ సమీక్షకు వెళ్తుంది.",
    accountability: "03 · జవాబుదారీతనం",
    closeTitle: "పరిష్కారాన్ని నిర్ధారించండి",
    closeText:
      "సిబ్బంది పని, ఆధారాన్ని నమోదు చేస్తారు. నివాసి ఫలితాన్ని ధృవీకరించవచ్చు లేదా ఫిర్యాదును తిరిగి తెరవవచ్చు.",
    roleOversight: "పాత్ర ఆధారిత పర్యవేక్షణ",
    boundary: "నమూనా పరిమితి",
    boundaryText:
      "ప్రస్తుత పటాలు, వ్యక్తులు కల్పితం. ధృవీకరణ, అనుమతి తర్వాత అధికారిక 86 వార్డుల సరిహద్దులు, శాఖ పరిధులను దిగుమతి చేయవచ్చు.",
  },
  hi: {
    operations: "संचालन खोलें",
    connection: "स्थानीय सिस्टम जाँचें",
    caveat:
      "काल्पनिक प्रशिक्षण डेटा · पार्षद द्वारा सौंपा गया प्रोटोटाइप · नगर निगम की स्वीकृति नहीं",
    caseJourney: "शिकायत की यात्रा",
    localPrototype: "स्थानीय प्रोटोटाइप",
    residentReport: "निवासी की रिपोर्ट",
    verifiedOutcome: "समस्या से सत्यापित समाधान तक",
    history: "हर बदलाव शिकायत के इतिहास में रहता है",
    currentDemo: "वर्तमान प्रदर्शन",
    clearerPath: "हर शिकायत के लिए स्पष्ट रास्ता",
    oneWorkflow:
      "यह प्रोटोटाइप नागरिक रिपोर्ट, सीमित स्टाफ कार्य और निवासी सत्यापन को जोड़ता है।",
    citizen: "01 · नागरिक",
    reportTitle: "पूरी जानकारी के साथ रिपोर्ट करें",
    reportText:
      "श्रेणी, समस्या का स्थान, विवरण या साक्ष्य चुनें और भेजने से पहले जाँचें।",
    routing: "02 · आवंटन",
    routeTitle: "जिम्मेदारी स्पष्ट करें",
    routeText:
      "प्रशिक्षण सीमाएँ और स्वीकृत नियम स्पष्ट मामलों को सौंपते हैं। अनिश्चित मामले मानव समीक्षा में जाते हैं।",
    accountability: "03 · जवाबदेही",
    closeTitle: "समाधान की पुष्टि करें",
    closeText:
      "कर्मचारी कार्य और साक्ष्य दर्ज करते हैं। निवासी परिणाम स्वीकार कर सकते हैं या मामला फिर खोल सकते हैं।",
    roleOversight: "भूमिका आधारित निगरानी",
    boundary: "प्रोटोटाइप की सीमा",
    boundaryText:
      "वर्तमान मानचित्र और लोग काल्पनिक हैं। सत्यापन और अनुमति के बाद आधिकारिक 86 वार्ड सीमाएँ और विभागीय क्षेत्र आयात किए जा सकते हैं।",
  },
};
