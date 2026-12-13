import { LanguageCode } from '../types';

export const CROP_NAME_MAP: Record<string, Partial<Record<LanguageCode, string>>> = {
  Rice: { kn: 'ಭತ್ತ', hi: 'चावल (धान)', te: 'వరి', ta: 'நெல்', ml: 'നെല്ല്' },
  Maize: { kn: 'ಮೆಕ್ಕೆಜೋಳ', hi: 'मक्का', te: 'మొక్కజొన్న', ta: 'மக்காச்சோளம்', ml: 'ചോളം' },
  Corn: { kn: 'ಮೆಕ್ಕೆಜೋಳ', hi: 'मक्का', te: 'మొక్కజొన్న', ta: 'மக்காச்சோளம்', ml: 'ചോളം' },
  Wheat: { kn: 'ಗೋಧಿ', hi: 'गेहूं', te: 'గోధుమ', ta: 'கோதுமை', ml: 'ഗോതമ്പ്' },
  Sorghum: { kn: 'ಜೋಳ', hi: 'ज्वार', te: 'జొన్న', ta: 'சோளம்', ml: 'മണിചോളം' },
  Ragi: { kn: 'ರಾಗಿ', hi: 'रागी (मडुआ)', te: 'రాగులు', ta: 'கேழ்வரகு (ராகி)', ml: 'റാഗി' },
  Chickpea: { kn: 'ಕಡಲೆ', hi: 'चना', te: 'శనగలు', ta: 'கொண்டைக்கடலை', ml: 'കടല' },
  Kidneybeans: { kn: 'ರಾಜ್ಮಾ', hi: 'राजमा', te: 'రాజ్మా', ta: 'ராஜ்மா', ml: 'രാജ്മ' },
  Pigeonpeas: { kn: 'ತೊಗರಿ', hi: 'अरहर (तूर)', te: 'కందులు', ta: 'துவரை', ml: 'തുവര' },
  Mungbean: { kn: 'ಹೆಸರು ಕಾಳು', hi: 'मूंग', te: 'పెసలు', ta: 'பாசிப்பயறு', ml: 'ചെറുപയർ' },
  Blackgram: { kn: 'ಉದ್ದು', hi: 'उड़द', te: 'మినుములు', ta: 'உளுந்து', ml: 'ഉഴുന്ന്' },
  Lentil: { kn: 'ಮಸೂರ್ ಬೇಳೆ', hi: 'मसूर', te: 'మసూర్ పప్పు', ta: 'மசூர் பருப்பு', ml: 'മസൂർ പരിപ്പ്' },
  Soybean: { kn: 'ಸೋಯಾಬೀನ್', hi: 'सोयाबीन', te: 'సోయాబీన్', ta: 'சோயாபீன்', ml: 'സോയാബീൻ' },
  Groundnut: { kn: 'ಶೇಂಗಾ (ಕಡಲೆಕಾಯಿ)', hi: 'मूंगफली', te: 'వేరుశెనగ', ta: 'நிலக்கடலை', ml: 'നിലക്കടല' },
  Mustard: { kn: 'ಸಾಸಿವೆ', hi: 'सरसों', te: 'ఆవాలు', ta: 'கடுகு', ml: 'കടുക്' },
  Tomato: { kn: 'ಟೊಮೆಟೊ', hi: 'टमाटर', te: 'టమాటా', ta: 'தக்காளி', ml: 'തക്കാളി' },
  Potato: { kn: 'ಆಲೂಗಡ್ಡೆ', hi: 'आलू', te: 'బంగాళాదుంప', ta: 'உருளைக்கிழங்கு', ml: 'ഉരുളക്കിഴങ്ങ്' },
  Onion: { kn: 'ಈರುಳ್ಳಿ', hi: 'प्याज', te: 'ఉల్లిపాయ', ta: 'வெங்காயம்', ml: 'ഉള്ളി' },
  Chilli: { kn: 'ಮೆಣಸಿನಕಾಯಿ', hi: 'मिर्च', te: 'మిరప', ta: 'மிளகாய்', ml: 'മുളക്' },
  Turmeric: { kn: 'ಅರಿಶಿನ', hi: 'हल्दी', te: 'పసుపు', ta: 'மஞ்சள்', ml: 'മഞ്ഞൾ' },
  Sugarcane: { kn: 'ಕಬ್ಬು', hi: 'गन्ना', te: 'చెరకు', ta: 'கரும்பு', ml: 'കരിമ്പ്' },
  Pomegranate: { kn: 'ದಾಳಿಂಬೆ', hi: 'अनार', te: 'దానిమ్మ', ta: 'மாதுளை', ml: 'മാതളനാരങ്ങ' },
  Banana: { kn: 'ಬಾಳೆಹಣ್ಣು', hi: 'केला', te: 'అరటి', ta: 'வாழை', ml: 'വാഴ' },
  Mango: { kn: 'ಮಾವು', hi: 'आम', te: 'మామిడి', ta: 'மாம்பழம்', ml: 'മാങ്ങ' },
  Grapes: { kn: 'ದ್ರಾಕ್ಷಿ', hi: 'अंगूर', te: 'ద్రాక్ష', ta: 'திராட்சை', ml: 'മുന്തിരി' },
  Watermelon: { kn: 'ಕಲ್ಲಂಗಡಿ', hi: 'तरबूज', te: 'పుచ్చకాయ', ta: 'தர்பூசணி', ml: 'തണ്ണിമത്തൻ' },
  Muskmelon: { kn: 'ಖರಬೂಜ', hi: 'खरबूजा', te: 'కర్బూజా', ta: 'முலாம்பழம்', ml: 'മസ്ക്‌മെലൺ' },
  Apple: { kn: 'ಸೇಬು', hi: 'सेब', te: 'యాపిల్', ta: 'ஆப்பிள்', ml: 'ആപ്പിൾ' },
  Orange: { kn: 'ಕಿತ್ತಳೆ', hi: 'संतरा', te: 'నారింజ', ta: 'ஆரஞ்சு', ml: 'ഓറഞ്ച്' },
  Papaya: { kn: 'ಪಪ್ಪಾಯಿ', hi: 'पपीता', te: 'బొప్పాయి', ta: 'பப்பாளி', ml: 'പപ്പായ' },
  Coconut: { kn: 'ತೆಂಗು', hi: 'नारियल', te: 'కొబ్బరి', ta: 'தென்னை', ml: 'തെങ്ങ്' },
  Cotton: { kn: 'ಹತ್ತಿ', hi: 'कपास', te: 'పత్తి', ta: 'பருத்தி', ml: 'പരുത്തി' },
  Jute: { kn: 'ಸೆಣಬು', hi: 'जूट', te: 'జనపనార', ta: 'சணல்', ml: 'ചണം' },
  Coffee: { kn: 'ಕಾಫಿ', hi: 'कॉफी', te: 'కాఫీ', ta: 'காபி', ml: 'കാപ്പി' },
  'Bell Pepper': { kn: 'ದೊಣ್ಣೆ ಮೆಣಸಿನಕಾಯಿ', hi: 'शिमला मिर्च', te: 'క్యాప్సికం', ta: 'குடைமிளகாய்', ml: 'കാപ്സിക്കം' },
};

export const DISEASE_NAME_MAP: Record<string, Partial<Record<LanguageCode, string>>> = {
  Healthy: { kn: 'ಆರೋಗ್ಯಕರ', hi: 'स्वस्थ', te: 'ఆరోగ్యకరమైనది', ta: 'ஆரோக்கியமானது', ml: 'ആരോഗ്യകരം' },
  'Leaf Blast': { kn: 'ಎಲೆ ಬೆಂಕಿ ರೋಗ (ಬ್ಲಾಸ್ಟ್)', hi: 'पत्ती झुलसा (ब्लास्ट)', te: 'ఆకు బ్లాస్ట్ తెగులు', ta: 'இலை குலை நோய்', ml: 'ഇല കരിച്ചിൽ (ബ്ലാസ്റ്റ്)' },
  'Brown Spot': { kn: 'ಕಂದು ಚುಕ್ಕೆ ರೋಗ', hi: 'भूरा धब्बा रोग', te: 'గోధుమ మచ్చ తెగులు', ta: 'பழுப்புப் புள்ளி நோய்', ml: 'തവിട്ട് പുള്ളി രോഗം' },
  'Bacterial Leaf Blight': { kn: 'ಬ್ಯಾಕ್ಟೀರಿಯಾ ಎಲೆ ಅಂಗಮಾರಿ', hi: 'जीवाणु पत्ती झुलसा', te: 'బాక్టీరియా ఆకు ఎండు తెగులు', ta: 'பாக்டீரியா இலை கருகல்', ml: 'ബാക്ടീരിയൽ ഇല കരിച്ചിൽ' },
  'Early Blight': { kn: 'ಆರಂಭಿಕ ಅಂಗಮಾರಿ ರೋಗ', hi: 'अगेती झुलसा', te: 'ముందస్తు ఆకు ఎండు తెగులు', ta: 'முன்பருவ கருகல் நோய்', ml: 'നേരത്തെയുള്ള ഇല കരിച്ചിൽ' },
  'Late Blight': { kn: 'ತಡವಾದ ಅಂಗಮಾರಿ ರೋಗ', hi: 'पछेती झुलसा', te: 'ఆలస్యపు ఆకు ఎండు తెగులు', ta: 'பிற்பருவ கருகல் நோய்', ml: 'വൈകിയ ഇല കരിച്ചിൽ' },
  'Common Rust': { kn: 'ಸಾಮಾನ್ಯ ತುಕ್ಕು ರೋಗ', hi: 'सामान्य रतुआ (रस्ट)', te: 'సాధారణ తుప్పు తెగులు', ta: 'துரு நோய்', ml: 'തുരുമ്പ് രോഗം' },
  'Gray Leaf Spot': { kn: 'ಬೂದು ಎಲೆ ಚುಕ್ಕೆ ರೋಗ', hi: 'ग्रे पत्ती धब्बा', te: 'బూడిద ఆకు మచ్చ', ta: 'சாம்பல் இலைப் புள்ளி', ml: 'ചാര ഇല പുള്ളി' },
  'Northern Leaf Blight': { kn: 'ಉತ್ತರ ಎಲೆ ಅಂಗಮಾರಿ', hi: 'उत्तरी पत्ती झुलसा', te: 'నార్తర్న్ ఆకు ఎండు తెగులు', ta: 'வடக்கு இலை கருகல்', ml: 'നോർത്തേൺ ഇല കരിച്ചിൽ' },
  'Brown Rust': { kn: 'ಕಂದು ತುಕ್ಕು ರೋಗ', hi: 'भूरा रतुआ', te: 'గోధుమ తుప్పు తెగులు', ta: 'பழுப்பு துரு நோய்', ml: 'തവിട്ട് തുരുമ്പ്' },
  'Yellow Rust': { kn: 'ಹಳದಿ ತುಕ್ಕು ರೋಗ', hi: 'पीला रतुआ', te: 'పసుపు తుప్పు తెగులు', ta: 'மஞ்சள் துரு நோய்', ml: 'മഞ്ഞ തുരുമ്പ്' },
  'Apple Scab': { kn: 'ಸೇಬು ಸ್ಕ್ಯಾಬ್ ರೋಗ', hi: 'सेब स्कैब', te: 'యాపిల్ స్కాబ్', ta: 'ஆப்பிள் ஸ்கேப்', ml: 'ആപ്പിൾ സ്കാബ്' },
  'Leaf Mold': { kn: 'ಎಲೆ ಬೂಷ್ಟು', hi: 'पत्ती फफूंदी', te: 'ఆకు బూజు', ta: 'இலை பூஞ்சை', ml: 'ഇല പൂപ്പൽ' },
};

export const SOIL_TYPE_MAP: Record<string, Partial<Record<LanguageCode, string>>> = {
  'Red Loam': { kn: 'ಕೆಂಪು ಮಣ್ಣು', hi: 'लाल दोमट', te: 'ఎర్ర నేల', ta: 'செம்மண்', ml: 'ചെമ്മണ്ണ്' },
  Alluvial: { kn: 'ಮೆಕ್ಕಲು ಮಣ್ಣು', hi: 'जलोढ़ मिट्टी', te: 'ఒండ్రు నేల', ta: 'வண்டல் மண்', ml: 'എക്കൽ മണ്ണ്' },
  'Black Cotton': { kn: 'ಕಪ್ಪು ಹತ್ತಿ ಮಣ್ಣು', hi: 'काली कपास मिट्टी', te: 'నల్ల రేగడి నేల', ta: 'கரிசல் மண்', ml: 'കറുത്ത പരുത്തി മണ്ണ്' },
  Laterite: { kn: 'ಲ್ಯಾಟರೈಟ್ ಮಣ್ಣು', hi: 'लैटेराइट मिट्टी', te: 'లాటరైట్ నేల', ta: 'செம்புரை மண்', ml: 'ലാറ്ററൈറ്റ് മണ്ണ്' },
  'Sandy Loam': { kn: 'ಮರಳು ಮಿಶ್ರಿತ ಮಣ್ಣು', hi: 'बलुई दोमट', te: 'ఇసుక నేల', ta: 'மணல் கலந்த மண்', ml: 'മണൽ കലർന്ന മണ്ണ്' },
  'Clay Loam': { kn: 'ಜೇಡಿ ಮಿಶ್ರಿತ ಮಣ್ಣು', hi: 'चिकनी दोमट', te: 'బంకమట్టి నేల', ta: 'களிமண்', ml: 'കളിമണ്ണ്' },
};

export function translateCrop(lang: LanguageCode, crop: string): { label: string; isFallback: boolean } {
  if (lang === 'en') return { label: crop, isFallback: false };
  const found = CROP_NAME_MAP[crop]?.[lang];
  return found ? { label: found, isFallback: false } : { label: crop, isFallback: true };
}

export function translateDisease(lang: LanguageCode, disease: string): { label: string; isFallback: boolean } {
  if (lang === 'en') return { label: disease, isFallback: false };
  const found = DISEASE_NAME_MAP[disease]?.[lang];
  return found ? { label: found, isFallback: false } : { label: disease, isFallback: true };
}

export function translateSoil(lang: LanguageCode, soil: string): string {
  if (lang === 'en') return soil;
  return SOIL_TYPE_MAP[soil]?.[lang] || soil;
}
