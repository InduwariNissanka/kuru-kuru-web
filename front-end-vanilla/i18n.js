/**
 * KURU-KURU · Language support (English / Sinhala / Tamil)
 *
 * How it works
 *  - Every piece of text is stored once per language in STR below.
 *  - In index.html, an element gets   data-i18n="key"              -> its text is replaced
 *                                     data-i18n-html="key"         -> its HTML is replaced (for text with <b>)
 *                                     data-i18n-placeholder="key"  -> its placeholder is replaced
 *                                     data-i18n-title="key"        -> its tooltip (title) is replaced
 *  - In map.js, use  I18N.t("key")  or  I18N.t("key", { id: "T001" })  for text built in JavaScript,
 *    and  I18N.status(tree.status)  to show a status in the chosen language.
 *  - Any <select class="lang-select"> on the page becomes a language picker.
 *  - The chosen language is saved in the browser (localStorage) and remembered after a refresh.
 *  - When the language changes, a "kuru:langchange" event is sent so map.js can redraw its lists.
 *
 * Status values (Healthy, Infected, ...) stay in English inside the code and on the server.
 * Only the text shown on screen is translated.
 *
 * Sinhala and Tamil text should be checked by a native speaker before the final demo.
 */

(function () {
    "use strict";

    const STORAGE_KEY = "kuru_lang";

    const LANGS = {
        en: "English",
        si: "සිංහල",
        ta: "தமிழ்",
    };

    const STR = {
        // ---------- Page title ----------
        "page.title": {
            en: "KURU-KURU · Red Palm Weevil early warning",
            si: "KURU-KURU · රතු කුරුමිණියා පූර්ව අනතුරු ඇඟවීම",
            ta: "KURU-KURU · சிவப்புக் கூன்வண்டு முன்னெச்சரிக்கை",
        },

        // ---------- Language picker ----------
        "lang.label": { en: "Language", si: "භාෂාව", ta: "மொழி" },

        // ---------- Top bar ----------
        "brand.tagline": {
            en: "Red Palm Weevil early warning",
            si: "රතු කුරුමිණියා පූර්ව අනතුරු ඇඟවීම",
            ta: "சிவப்புக் கூன்வண்டு முன்னெச்சரிக்கை",
        },
        "nav.home": { en: "Home", si: "මුල් පිටුව", ta: "முகப்பு" },
        "nav.livemap": { en: "Live map", si: "සජීවී සිතියම", ta: "நேரடி வரைபடம்" },
        "nav.alerts": { en: "Alerts", si: "අනතුරු ඇඟවීම්", ta: "எச்சரிக்கைகள்" },
        "nav.about": { en: "About us", si: "අප ගැන", ta: "எங்களைப் பற்றி" },
        "nav.aboutShort": { en: "About", si: "අප ගැන", ta: "பற்றி" },
        "topbar.live": { en: "Live · Sri Lanka time", si: "සජීවී · ශ්‍රී ලංකා වේලාව", ta: "நேரலை · இலங்கை நேரம்" },
        "topbar.logout": { en: "Log Out", si: "ඉවත් වන්න", ta: "வெளியேறு" },
        "topbar.user": { en: "User", si: "පරිශීලක", ta: "பயனர்" },

        // User roles (come from the server in English)
        "role.Admin": { en: "Admin", si: "පරිපාලක", ta: "நிர்வாகி" },
        "role.Field Officer": { en: "Field Officer", si: "ක්ෂේත්‍ර නිලධාරී", ta: "கள அலுவலர்" },

        // ---------- Login screen ----------
        "login.subtitle": {
            en: "Red Palm Weevil early warning & monitoring",
            si: "රතු කුරුමිණියා පූර්ව අනතුරු ඇඟවීම සහ නිරීක්ෂණය",
            ta: "சிவப்புக் கூன்வண்டு முன்னெச்சரிக்கை மற்றும் கண்காணிப்பு",
        },
        "login.username": { en: "Username", si: "පරිශීලක නාමය", ta: "பயனர் பெயர்" },
        "login.usernamePh": { en: "e.g. admin or officer", si: "උදා: admin හෝ officer", ta: "எ.கா. admin அல்லது officer" },
        "login.password": { en: "Password", si: "මුරපදය", ta: "கடவுச்சொல்" },
        "login.passwordPh": { en: "Enter password", si: "මුරපදය ඇතුළත් කරන්න", ta: "கடவுச்சொல்லை உள்ளிடவும்" },
        "login.togglePassword": { en: "Toggle password", si: "මුරපදය පෙන්වන්න/සඟවන්න", ta: "கடவுச்சொல்லைக் காட்டு/மறை" },
        "login.submit": { en: "Sign in to Dashboard", si: "උපකරණ පුවරුවට පිවිසෙන්න", ta: "டாஷ்போர்டில் உள்நுழைக" },
        "login.authenticating": { en: "Authenticating...", si: "තහවුරු කරමින්...", ta: "சரிபார்க்கிறது..." },
        "login.demo": { en: "Demo accounts for testing:", si: "පරීක්ෂණය සඳහා ආදර්ශ ගිණුම්:", ta: "சோதனைக்கான மாதிரி கணக்குகள்:" },
        "login.demoAdmin": { en: "Admin", si: "පරිපාලක", ta: "நிர்வாகி" },
        "login.demoOfficer": { en: "Field Officer", si: "ක්ෂේත්‍ර නිලධාරී", ta: "கள அலுவலர்" },
        "login.errEmpty": {
            en: "Please enter both username and password.",
            si: "කරුණාකර පරිශීලක නාමය සහ මුරපදය යන දෙකම ඇතුළත් කරන්න.",
            ta: "பயனர் பெயர் மற்றும் கடவுச்சொல் இரண்டையும் உள்ளிடவும்.",
        },
        "login.errInvalid": { en: "Invalid credentials.", si: "වලංගු නොවන පිවිසුම් තොරතුරු.", ta: "தவறான உள்நுழைவு விவரங்கள்." },

        // ---------- Home: hero ----------
        "home.eyebrow": {
            en: "Acoustic early warning for coconut palms",
            si: "පොල් ගස් සඳහා ශ්‍රව්‍ය පූර්ව අනතුරු ඇඟවීම",
            ta: "தென்னை மரங்களுக்கான ஒலி முன்னெச்சரிக்கை",
        },
        "home.heroA": { en: "Listening to palms", si: "පොල් ගස්වලට සවන් දෙමු", ta: "தென்னைகளைக் கேட்கிறோம்" },
        "home.heroB": { en: "before they fall", si: "ඒවා වැටෙන්නට පෙර", ta: "அவை விழும் முன்பே" },
        "home.openMap": { en: "Open the live map", si: "සජීවී සිතියම විවෘත කරන්න", ta: "நேரடி வரைபடத்தைத் திற" },
        "home.howItWorks": { en: "How it works", si: "එය ක්‍රියා කරන ආකාරය", ta: "இது எப்படி செயல்படுகிறது" },

        // ---------- Home: find a palm ----------
        "find.title": { en: "Find a palm", si: "ගසක් සොයන්න", ta: "ஒரு மரத்தைத் தேடுக" },
        "find.desc": {
            en: "Type a palm ID to see its status and coordinates.",
            si: "ගසේ තත්ත්වය සහ ඛණ්ඩාංක බැලීමට එහි ID අංකය ටයිප් කරන්න.",
            ta: "நிலை மற்றும் ஆயத்தொலைவுகளைக் காண மரத்தின் ID-ஐ உள்ளிடவும்.",
        },
        "find.placeholder": { en: "e.g. T001, T002", si: "උදා: T001, T002", ta: "எ.கா. T001, T002" },
        "find.button": { en: "Find palm", si: "ගස සොයන්න", ta: "மரத்தைத் தேடு" },
        "find.errEmpty": {
            en: "Please enter a palm ID, e.g. T001",
            si: "කරුණාකර ගසේ ID අංකයක් ඇතුළත් කරන්න, උදා: T001",
            ta: "மரத்தின் ID-ஐ உள்ளிடவும், எ.கா. T001",
        },
        "find.errNone": {
            en: 'No monitored palm found matching "{q}"',
            si: '"{q}" ට ගැළපෙන නිරීක්ෂිත ගසක් හමු නොවීය',
            ta: '"{q}" உடன் பொருந்தும் கண்காணிக்கப்படும் மரம் எதுவும் இல்லை',
        },
        "find.resultLine": {
            en: "Battery: <b>{bat}</b> · Last report: <b>{time}</b>",
            si: "බැටරිය: <b>{bat}</b> · අවසන් වාර්තාව: <b>{time}</b>",
            ta: "பேட்டரி: <b>{bat}</b> · கடைசி அறிக்கை: <b>{time}</b>",
        },
        "find.viewOnMap": { en: "View on live map", si: "සජීවී සිතියමේ බලන්න", ta: "நேரடி வரைபடத்தில் காண்க" },

        // ---------- Home: stat cards ----------
        "stat.totalTitle": { en: "Monitored Palms", si: "නිරීක්ෂිත ගස්", ta: "கண்காணிக்கப்படும் மரங்கள்" },
        "stat.totalDesc": {
            en: "Active sensor nodes across plantation blocks.",
            si: "වගා කොටස් පුරා ක්‍රියාත්මක සංවේදක නෝඩ්.",
            ta: "தோட்டப் பகுதிகள் முழுவதும் இயங்கும் சென்சார் நோட்கள்.",
        },
        "stat.infTitle": { en: "RPW Infected", si: "කුරුමිණියා ආසාදිත", ta: "கூன்வண்டு பாதிப்பு" },
        "stat.infDesc": {
            en: "Urgent physical inspection required.",
            si: "හදිසි භෞතික පරීක්ෂාවක් අවශ්‍යයි.",
            ta: "உடனடி நேரடி ஆய்வு தேவை.",
        },
        "stat.heaTitle": { en: "Healthy Palms", si: "නිරෝගී ගස්", ta: "ஆரோக்கியமான மரங்கள்" },
        "stat.heaDesc": {
            en: "Normal baseline acoustics. Zero larvae detected.",
            si: "සාමාන්‍ය ශබ්ද මට්ටම. කීටයන් හඳුනාගෙන නැත.",
            ta: "இயல்பான ஒலி நிலை. புழுக்கள் எதுவும் கண்டறியப்படவில்லை.",
        },
        "stat.offTitle": { en: "Not Connected", si: "සම්බන්ධ නැත", ta: "இணைக்கப்படவில்லை" },
        "stat.offDesc": {
            en: "Sensors offline or telemetry awaiting signal.",
            si: "සංවේදක නොබැඳි හෝ දත්ත සංඥාව බලාපොරොත්තුවෙන්.",
            ta: "சென்சார்கள் இணைப்பில் இல்லை அல்லது தரவு சமிக்ஞைக்காகக் காத்திருக்கிறது.",
        },
        "stat.batTitle": { en: "Battery Low", si: "බැටරිය අඩුයි", ta: "பேட்டரி குறைவு" },
        "stat.batDesc": {
            en: "Nodes requiring solar or battery check.",
            si: "සූර්ය පැනලය හෝ බැටරිය පරීක්ෂා කළ යුතු නෝඩ්.",
            ta: "சோலார் அல்லது பேட்டரி சோதனை தேவைப்படும் நோட்கள்.",
        },

        // ---------- Home: priority list ----------
        "prio.title": { en: "Inspection Priority List", si: "පරීක්ෂා කිරීමේ ප්‍රමුඛතා ලැයිස්තුව", ta: "ஆய்வு முன்னுரிமைப் பட்டியல்" },
        "prio.desc": {
            en: "Palms to check first in the field based on acoustic larva signatures or sensor alerts.",
            si: "කීට ශබ්ද රටා හෝ සංවේදක අනතුරු ඇඟවීම් අනුව ක්ෂේත්‍රයේ මුලින්ම පරීක්ෂා කළ යුතු ගස්.",
            ta: "புழு ஒலி அடையாளங்கள் அல்லது சென்சார் எச்சரிக்கைகளின் அடிப்படையில் முதலில் ஆய்வு செய்ய வேண்டிய மரங்கள்.",
        },
        "prio.emptyTitle": { en: "All palms are healthy!", si: "සියලුම ගස් නිරෝගීයි!", ta: "அனைத்து மரங்களும் ஆரோக்கியமாக உள்ளன!" },
        "prio.emptyText": {
            en: "No larvae feeding vibrations detected today.",
            si: "අද කීටයන් කෑමේ කම්පන හඳුනාගෙන නැත.",
            ta: "இன்று புழுக்கள் உண்ணும் அதிர்வுகள் எதுவும் கண்டறியப்படவில்லை.",
        },

        // ---------- Home: how it works ----------
        "how.title": { en: "How KURU-KURU Works", si: "KURU-KURU ක්‍රියා කරන ආකාරය", ta: "KURU-KURU எப்படி செயல்படுகிறது" },
        "how.subtitle": {
            en: "From sound vibrations inside the trunk to an actionable alert on your plantation map.",
            si: "කඳ තුළ ඇති ශබ්ද කම්පනවල සිට ඔබේ වගා සිතියමේ ක්‍රියාත්මක කළ හැකි අනතුරු ඇඟවීමක් දක්වා.",
            ta: "மரத்தண்டுக்குள் உள்ள ஒலி அதிர்வுகளிலிருந்து உங்கள் தோட்ட வரைபடத்தில் செயல்படக்கூடிய எச்சரிக்கை வரை.",
        },
        "how.s1Title": { en: "1. Listen Inside", si: "1. ඇතුළතට සවන් දීම", ta: "1. உள்ளே கேட்டல்" },
        "how.s1Text": {
            en: "A piezoelectric contact sensor on the trunk captures vibrations directly from within the palm wood.",
            si: "කඳ මත ඇති පීසෝ-විද්‍යුත් ස්පර්ශ සංවේදකයක් ගසේ ලී තුළින්ම කම්පන ග්‍රහණය කරයි.",
            ta: "மரத்தண்டில் பொருத்தப்பட்ட பீசோஎலக்ட்ரிக் தொடு சென்சார் மரத்தின் உள்ளிருந்து நேரடியாக அதிர்வுகளைப் பிடிக்கிறது.",
        },
        "how.s2Title": { en: "2. AI Sound Analysis", si: "2. AI ශබ්ද විශ්ලේෂණය", ta: "2. AI ஒலி பகுப்பாய்வு" },
        "how.s2Text": {
            en: "Recordings are processed into MFCC sound features and evaluated by an acoustic larva classification model.",
            si: "පටිගත කිරීම් MFCC ශබ්ද ලක්ෂණ බවට පත් කර කීට ශබ්ද වර්ගීකරණ ආකෘතියක් මගින් ඇගයීමට ලක් කෙරේ.",
            ta: "பதிவுகள் MFCC ஒலி அம்சங்களாக மாற்றப்பட்டு, புழு ஒலி வகைப்படுத்தல் மாதிரியால் மதிப்பிடப்படுகின்றன.",
        },
        "how.s3Title": { en: "3. Live GPS Map", si: "3. සජීවී GPS සිතියම", ta: "3. நேரடி GPS வரைபடம்" },
        "how.s3Text": {
            en: "Sensor nodes plot their precise GPS positions on satellite and street maps for targeted field inspection.",
            si: "ඉලක්කගත ක්ෂේත්‍ර පරීක්ෂාව සඳහා සංවේදක නෝඩ් ඒවායේ නිවැරදි GPS පිහිටීම් චන්ද්‍රිකා සහ වීදි සිතියම් මත පෙන්වයි.",
            ta: "இலக்கு வைத்த கள ஆய்வுக்காக சென்சார் நோட்கள் தங்கள் துல்லியமான GPS இருப்பிடங்களை செயற்கைக்கோள் மற்றும் தெரு வரைபடங்களில் காட்டுகின்றன.",
        },
        "how.s4Title": { en: "4. Early Treatment", si: "4. කලින් ප්‍රතිකාර", ta: "4. ஆரம்ப சிகிச்சை" },
        "how.s4Text": {
            en: "Field officers treat only affected palms with trunk micro-injections before irreversible crown damage occurs.",
            si: "ආපසු හැරවිය නොහැකි මුදුනේ හානියක් සිදුවීමට පෙර ක්ෂේත්‍ර නිලධාරීන් කඳට ක්ෂුද්‍ර එන්නත් මගින් ආසාදිත ගස්වලට පමණක් ප්‍රතිකාර කරයි.",
            ta: "சரிசெய்ய முடியாத கொண்டை சேதம் ஏற்படும் முன், கள அலுவலர்கள் பாதிக்கப்பட்ட மரங்களுக்கு மட்டும் தண்டு நுண்-ஊசி மூலம் சிகிச்சை அளிக்கின்றனர்.",
        },

        // ---------- Footers ----------
        "footer.title": {
            en: "KURU-KURU · Red Palm Weevil Acoustic Early Warning System",
            si: "KURU-KURU · රතු කුරුමිණියා ශ්‍රව්‍ය පූර්ව අනතුරු ඇඟවීමේ පද්ධතිය",
            ta: "KURU-KURU · சிவப்புக் கூன்வண்டு ஒலி முன்னெச்சரிக்கை அமைப்பு",
        },
        "footer.homeSmall": {
            en: "Designed for General Sir John Kotelawala Defence University",
            si: "ජෙනරාල් ශ්‍රීමත් ජෝන් කොතලාවල ආරක්ෂක විශ්වවිද්‍යාලය සඳහා නිර්මාණය කරන ලදී",
            ta: "ஜெனரல் சர் ஜோன் கொத்தலாவல பாதுகாப்பு பல்கலைக்கழகத்திற்காக வடிவமைக்கப்பட்டது",
        },
        "footer.aboutSmall": {
            en: "Designed for Kotelawala.",
            si: "කොතලාවල සඳහා නිර්මාණය කරන ලදී.",
            ta: "கொத்தலாவலவிற்காக வடிவமைக்கப்பட்டது.",
        },

        // ---------- Live map: summary card ----------
        "dash.overview": { en: "Live Plantation Overview", si: "සජීවී වගා දළ විශ්ලේෂණය", ta: "நேரடி தோட்ட மேலோட்டம்" },
        "dash.tz": { en: "Sri Lanka time", si: "ශ්‍රී ලංකා වේලාව", ta: "இலங்கை நேரம்" },
        "dash.siteName": { en: "Main Coconut Plantation", si: "ප්‍රධාන පොල් වත්ත", ta: "பிரதான தென்னந்தோட்டம்" },
        "dash.siteSub": {
            en: "Monitored Palms · Autonomous Sensor Array",
            si: "නිරීක්ෂිත ගස් · ස්වයංක්‍රීය සංවේදක ජාලය",
            ta: "கண்காணிக்கப்படும் மரங்கள் · தானியங்கி சென்சார் வலையமைப்பு",
        },
        "dash.stackLabel": { en: "Status distribution", si: "තත්ත්ව ව්‍යාප්තිය", ta: "நிலை பரவல்" },
        "count.infected": { en: "Infected", si: "ආසාදිත", ta: "பாதிப்பு" },
        "count.healthy": { en: "Healthy", si: "නිරෝගී", ta: "ஆரோக்கியம்" },
        "count.offline": { en: "Offline", si: "නොබැඳි", ta: "இணைப்பில்லை" },
        "count.lowBatt": { en: "Low Batt", si: "බැටරි අඩු", ta: "பேட்டரி குறைவு" },

        // ---------- Live map: action buttons ----------
        "dash.addMap": { en: "+ Add (Map)", si: "+ එක් කරන්න (සිතියම)", ta: "+ சேர் (வரைபடம்)" },
        "dash.cancelPlacement": { en: "Cancel Placement", si: "ස්ථානගත කිරීම අවලංගු කරන්න", ta: "இடுவதை ரத்துசெய்" },
        "dash.coords": { en: "Coordinates", si: "ඛණ්ඩාංක", ta: "ஆயத்தொலைவுகள்" },
        "dash.myGps": { en: "My GPS", si: "මගේ GPS", ta: "என் GPS" },

        // ---------- Live map: add-node forms ----------
        "form.mapTitle": { en: "Place New Sensor Node", si: "නව සංවේදක නෝඩයක් ස්ථානගත කරන්න", ta: "புதிய சென்சார் நோடை இடுக" },
        "form.mapDesc": {
            en: "Click anywhere on the map to position the node pin.",
            si: "නෝඩ් පින් එක තැබීමට සිතියමේ ඕනෑම තැනක ක්ලික් කරන්න.",
            ta: "நோட் குறியை வைக்க வரைபடத்தில் எங்காவது கிளிக் செய்யவும்.",
        },
        "form.coordsTitle": { en: "Register via Coordinates", si: "ඛණ්ඩාංක මගින් ලියාපදිංචි කරන්න", ta: "ஆயத்தொலைவுகள் மூலம் பதிவு செய்க" },
        "form.coordsDesc": {
            en: "Enter the latitude and longitude of the palm trunk.",
            si: "ගසේ කඳේ අක්ෂාංශය සහ දේශාංශය ඇතුළත් කරන්න.",
            ta: "மரத்தண்டின் அட்சரேகை மற்றும் தீர்க்கரேகையை உள்ளிடவும்.",
        },
        "form.coordsFound": {
            en: "Location selected on the map. Enter the node details below.",
            si: "සිතියමේ ස්ථානය තෝරා ඇත. පහතින් නෝඩයේ විස්තර ඇතුළත් කරන්න.",
            ta: "வரைபடத்தில் இடம் தேர்ந்தெடுக்கப்பட்டது. கீழே நோட் விவரங்களை உள்ளிடவும்.",
        },
        "form.treeId": { en: "Tree ID", si: "ගස් ID", ta: "மர ID" },
        "form.nodeId": { en: "Node ID", si: "නෝඩ් ID", ta: "நோட் ID" },
        "form.latitude": { en: "Latitude", si: "අක්ෂාංශය", ta: "அட்சரேகை" },
        "form.longitude": { en: "Longitude", si: "දේශාංශය", ta: "தீர்க்கரேகை" },
        "form.clickOnMap": { en: "Click on map", si: "සිතියම මත ක්ලික් කරන්න", ta: "வரைபடத்தில் கிளிக் செய்க" },
        "form.initialStatus": { en: "Initial Status", si: "ආරම්භක තත්ත්වය", ta: "ஆரம்ப நிலை" },
        "form.search": { en: "Search", si: "සොයන්න", ta: "தேடு" },
        "form.save": { en: "Save Node", si: "නෝඩය සුරකින්න", ta: "நோடைச் சேமி" },
        "form.saving": { en: "Saving...", si: "සුරකිමින්...", ta: "சேமிக்கிறது..." },
        "form.adding": { en: "Adding...", si: "එක් කරමින්...", ta: "சேர்க்கிறது..." },
        "form.cancel": { en: "Cancel", si: "අවලංගු කරන්න", ta: "ரத்துசெய்" },
        "form.errPinFirst": {
            en: "Please click on the map to place the sensor pin first.",
            si: "කරුණාකර පළමුව සංවේදක පින් එක තැබීමට සිතියම මත ක්ලික් කරන්න.",
            ta: "முதலில் சென்சார் குறியை வைக்க வரைபடத்தில் கிளிக் செய்யவும்.",
        },
        "form.errIds": {
            en: "Tree ID and Node ID are required.",
            si: "ගස් ID සහ නෝඩ් ID අනිවාර්යයි.",
            ta: "மர ID மற்றும் நோட் ID இரண்டும் தேவை.",
        },
        "form.errCoords": {
            en: "Please enter valid coordinates (Lat: -90 to 90, Lng: -180 to 180).",
            si: "කරුණාකර වලංගු ඛණ්ඩාංක ඇතුළත් කරන්න (අක්ෂාංශ: -90 සිට 90, දේශාංශ: -180 සිට 180).",
            ta: "சரியான ஆயத்தொலைவுகளை உள்ளிடவும் (அட்ச: -90 முதல் 90, தீர்க்க: -180 முதல் 180).",
        },
        "form.errRegister": { en: "Failed to register node.", si: "නෝඩය ලියාපදිංචි කිරීම අසාර්ථක විය.", ta: "நோடைப் பதிவு செய்ய முடியவில்லை." },

        // ---------- Live map: palms list ----------
        "list.title": { en: "Palms List", si: "ගස් ලැයිස්තුව", ta: "மரங்களின் பட்டியல்" },
        "list.hint": { en: "Click palm to inspect", si: "පරීක්ෂා කිරීමට ගස මත ක්ලික් කරන්න", ta: "ஆய்வு செய்ய மரத்தைக் கிளிக் செய்க" },
        "list.emptyTitle": { en: "No palms found", si: "ගස් හමු නොවීය", ta: "மரங்கள் எதுவும் இல்லை" },
        "list.emptyText": {
            en: "Try adjusting your search query or filter options.",
            si: "ඔබේ සෙවුම හෝ පෙරහන් විකල්ප වෙනස් කර බලන්න.",
            ta: "உங்கள் தேடல் அல்லது வடிகட்டி விருப்பங்களை மாற்றிப் பாருங்கள்.",
        },
        "list.rowSub": { en: "Batt {bat} · {time}", si: "බැටරි {bat} · {time}", ta: "பேட்டரி {bat} · {time}" },
        "list.noData": { en: "No data", si: "දත්ත නැත", ta: "தரவு இல்லை" },

        // ---------- Live map: map controls & legend ----------
        "map.street": { en: "Map", si: "සිතියම", ta: "வரைபடம்" },
        "map.satellite": { en: "Satellite", si: "චන්ද්‍රිකා", ta: "செயற்கைக்கோள்" },
        "map.zoomIn": { en: "Zoom in", si: "විශාල කරන්න", ta: "பெரிதாக்கு" },
        "map.zoomOut": { en: "Zoom out", si: "කුඩා කරන්න", ta: "சிறிதாக்கு" },
        "map.fit": { en: "Show whole plantation", si: "සම්පූර්ණ වත්ත පෙන්වන්න", ta: "முழுத் தோட்டத்தையும் காட்டு" },
        "map.locate": { en: "Centre on my location", si: "මගේ ස්ථානය මැදට ගන්න", ta: "என் இருப்பிடத்தை மையப்படுத்து" },

        // ---------- Live map: notices ----------
        "notice.geoUnsupported": {
            en: "Geolocation is not supported by your browser.",
            si: "ඔබේ බ්‍රවුසරය ස්ථාන හඳුනාගැනීමට සහාය නොදක්වයි.",
            ta: "உங்கள் உலாவி இருப்பிடக் கண்டறிதலை ஆதரிக்கவில்லை.",
        },
        "notice.locating": {
            en: "Locating your GPS coordinates...",
            si: "ඔබේ GPS ඛණ්ඩාංක සොයමින්...",
            ta: "உங்கள் GPS ஆயத்தொலைவுகளைக் கண்டறிகிறது...",
        },
        "notice.gpsAccuracy": { en: "GPS accuracy: ±{m}m", si: "GPS නිරවද්‍යතාව: ±{m}m", ta: "GPS துல்லியம்: ±{m}மீ" },
        "notice.gpsError": { en: "GPS error: {msg}", si: "GPS දෝෂය: {msg}", ta: "GPS பிழை: {msg}" },
        "notice.dropPin": {
            en: "Click anywhere on the map to drop the sensor node pin.",
            si: "සංවේදක නෝඩ් පින් එක දැමීමට සිතියමේ ඕනෑම තැනක ක්ලික් කරන්න.",
            ta: "சென்சார் நோட் குறியை இட வரைபடத்தில் எங்காவது கிளிக் செய்யவும்.",
        },
        "notice.locationFound": {
            en: "Location found. Enter the Tree ID and Node ID, then click Save Node.",
            si: "ස්ථානය හමු විය. ගස් ID සහ නෝඩ් ID ඇතුළත් කර, නෝඩය සුරකින්න ක්ලික් කරන්න.",
            ta: "இடம் கண்டறியப்பட்டது. மர ID மற்றும் நோட் ID-ஐ உள்ளிட்டு, நோடைச் சேமி என்பதைக் கிளிக் செய்யவும்.",
        },
        "notice.pinPlaced": {
            en: "Pin placed! Drag to adjust or click Save Node.",
            si: "පින් එක තැබුවා! සීරුමාරු කිරීමට ඇදගෙන යන්න හෝ නෝඩය සුරකින්න ක්ලික් කරන්න.",
            ta: "குறி இடப்பட்டது! சரிசெய்ய இழுக்கவும் அல்லது நோடைச் சேமி என்பதைக் கிளிக் செய்யவும்.",
        },
        "notice.registered": {
            en: "Palm {id} registered successfully!",
            si: "{id} ගස සාර්ථකව ලියාපදිංචි කරන ලදී!",
            ta: "{id} மரம் வெற்றிகரமாகப் பதிவு செய்யப்பட்டது!",
        },
        "notice.deleted": { en: "Palm {id} deleted.", si: "{id} ගස මකා දමන ලදී.", ta: "{id} மரம் நீக்கப்பட்டது." },

        // ---------- Delete ----------
        "delete.confirm": {
            en: "Are you sure you want to delete {tree} ({node})? This cannot be undone.",
            si: "{tree} ({node}) මකා දැමීමට ඔබට විශ්වාසද? මෙය ආපසු හැරවිය නොහැක.",
            ta: "{tree} ({node}) ஐ நிச்சயமாக நீக்க வேண்டுமா? இதைத் திரும்பப் பெற முடியாது.",
        },
        "delete.deleting": { en: "Deleting...", si: "මකමින්...", ta: "நீக்குகிறது..." },
        "delete.failed": { en: "Could not delete node.", si: "නෝඩය මකා දැමිය නොහැකි විය.", ta: "நோடை நீக்க முடியவில்லை." },

        // ---------- Palm details panel ----------
        "panel.label": { en: "Palm details", si: "ගසේ විස්තර", ta: "மர விவரங்கள்" },
        "panel.close": { en: "Close details (Esc)", si: "විස්තර වසන්න (Esc)", ta: "விவரங்களை மூடு (Esc)" },
        "panel.sensorNode": { en: "Sensor Node: {node}", si: "සංවේදක නෝඩය: {node}", ta: "சென்சார் நோட்: {node}" },
        "panel.today": { en: "Today", si: "අද", ta: "இன்று" },
        "panel.battery": { en: "Sensor Battery", si: "සංවේදක බැටරිය", ta: "சென்சார் பேட்டரி" },
        "panel.type": { en: "Type", si: "වර්ගය", ta: "வகை" },
        "panel.registered": { en: "Registered", si: "ලියාපදිංචි", ta: "பதிவு செய்யப்பட்டது" },
        "panel.baseline": { en: "Baseline", si: "මූලික", ta: "அடிப்படை" },
        "panel.directions": { en: "Directions", si: "මාර්ගය", ta: "வழிகாட்டல்" },
        "panel.delete": { en: "Delete", si: "මකන්න", ta: "நீக்கு" },

        "callout.infTitle": { en: "Inspect this palm today", si: "අදම මෙම ගස පරීක්ෂා කරන්න", ta: "இந்த மரத்தை இன்றே ஆய்வு செய்யுங்கள்" },
        "callout.infText": {
            en: "The acoustic contact sensor detected sound vibrations matching Red Palm Weevil larvae feeding. Confirm with an immediate field inspection.",
            si: "රතු කුරුමිණියාගේ කීටයන් කෑමට ගැළපෙන ශබ්ද කම්පන ශ්‍රව්‍ය ස්පර්ශ සංවේදකය මගින් හඳුනාගෙන ඇත. වහාම ක්ෂේත්‍ර පරීක්ෂාවකින් තහවුරු කරන්න.",
            ta: "சிவப்புக் கூன்வண்டு புழுக்கள் உண்ணும் ஒலியுடன் பொருந்தும் அதிர்வுகளை சென்சார் கண்டறிந்துள்ளது. உடனடி கள ஆய்வு மூலம் உறுதிப்படுத்தவும்.",
        },
        "callout.offTitle": { en: "Sensor Node Disconnected", si: "සංවේදක නෝඩය විසන්ධි වී ඇත", ta: "சென்சார் நோட் துண்டிக்கப்பட்டது" },
        "callout.offText": {
            en: "Sensor node is currently offline or unreachable. Check the node battery, cabling, and RF wireless antenna.",
            si: "සංවේදක නෝඩය දැනට නොබැඳි හෝ ළඟා විය නොහැක. නෝඩයේ බැටරිය, රැහැන් සහ රේඩියෝ ඇන්ටනාව පරීක්ෂා කරන්න.",
            ta: "சென்சார் நோட் தற்போது இணைப்பில் இல்லை அல்லது அணுக முடியவில்லை. நோட் பேட்டரி, கம்பிகள் மற்றும் வயர்லெஸ் ஆன்டெனாவைச் சரிபார்க்கவும்.",
        },
        "callout.batTitle": { en: "Sensor Battery Low", si: "සංවේදක බැටරිය අඩුයි", ta: "சென்சார் பேட்டரி குறைவு" },
        "callout.batText": {
            en: "Sensor node battery is critically low. Recharge or replace battery pack to prevent monitoring interruption.",
            si: "සංවේදක නෝඩයේ බැටරිය ඉතා අඩුයි. නිරීක්ෂණය බාධා නොවීමට බැටරිය නැවත ආරෝපණය කරන්න හෝ මාරු කරන්න.",
            ta: "சென்சார் நோட் பேட்டரி மிகவும் குறைவாக உள்ளது. கண்காணிப்பு தடைபடாமல் இருக்க பேட்டரியை மீண்டும் சார்ஜ் செய்யவும் அல்லது மாற்றவும்.",
        },
        "callout.faultTitle": { en: "Sensor fault reported", si: "සංවේදක දෝෂයක් වාර්තා විය", ta: "சென்சார் பழுது அறிவிக்கப்பட்டது" },
        "callout.faultText": {
            en: "The node is alive but its sensor failed during the last session. Check the sensor and wiring.",
            si: "නෝඩය ක්‍රියාත්මක නමුත් අවසන් වාරයේදී එහි සංවේදකය අසාර්ථක විය. සංවේදකය සහ රැහැන් පරීක්ෂා කරන්න.",
            ta: "நோட் இயங்குகிறது, ஆனால் கடைசி அமர்வில் அதன் சென்சார் செயலிழந்தது. சென்சார் மற்றும் கம்பிகளைச் சரிபார்க்கவும்.",
        },
        "callout.inconTitle": { en: "Inconclusive reading", si: "නිශ්චිත නොවන කියවීමක්", ta: "முடிவில்லாத அளவீடு" },
        "callout.inconText": {
            en: "The last recording could not be classified. The node will retry on its next session.",
            si: "අවසන් පටිගත කිරීම වර්ගීකරණය කළ නොහැකි විය. නෝඩය ඊළඟ වාරයේදී නැවත උත්සාහ කරයි.",
            ta: "கடைசிப் பதிவை வகைப்படுத்த முடியவில்லை. நோட் அடுத்த அமர்வில் மீண்டும் முயலும்.",
        },
        "callout.okTitle": { en: "Healthy condition", si: "නිරෝගී තත්ත්වය", ta: "ஆரோக்கியமான நிலை" },
        "callout.okText": {
            en: "Acoustic baseline is normal. No larvae chewing vibrations identified.",
            si: "ශබ්ද මට්ටම සාමාන්‍යයි. කීටයන් හපන කම්පන හඳුනාගෙන නැත.",
            ta: "ஒலி நிலை இயல்பாக உள்ளது. புழுக்கள் மெல்லும் அதிர்வுகள் எதுவும் கண்டறியப்படவில்லை.",
        },

        // ---------- Status values (shown on screen only) ----------
        "status.Healthy": { en: "Healthy", si: "නිරෝගී", ta: "ஆரோக்கியம்" },
        "status.Infected": { en: "Infected", si: "ආසාදිත", ta: "பாதிப்பு" },
        "status.Node Not Connected": { en: "Node Not Connected", si: "නෝඩය සම්බන්ධ නැත", ta: "நோட் இணைக்கப்படவில்லை" },
        "status.Battery Low": { en: "Battery Low", si: "බැටරිය අඩුයි", ta: "பேட்டரி குறைவு" },
        "status.Inconclusive": { en: "Inconclusive", si: "නිශ්චිත නැත", ta: "முடிவில்லை" },
        "status.Sensor Fault": { en: "Sensor Fault", si: "සංවේදක දෝෂය", ta: "சென்சார் பழுது" },
        // Legend / chip wording
        "status.notConnected": { en: "Not Connected", si: "සම්බන්ධ නැත", ta: "இணைக்கப்படவில்லை" },

        // ---------- Alerts page ----------
        "alerts.title": { en: "Alerts & Detection Events", si: "අනතුරු ඇඟවීම් සහ හඳුනාගැනීම්", ta: "எச்சரிக்கைகள் மற்றும் கண்டறிதல் நிகழ்வுகள்" },
        "alerts.desc": {
            en: "Events triggered by internal acoustic sensors. Review and verify detections on the live map.",
            si: "අභ්‍යන්තර ශ්‍රව්‍ය සංවේදක මගින් ඇති වූ සිදුවීම්. සජීවී සිතියමේ හඳුනාගැනීම් සමාලෝචනය කර තහවුරු කරන්න.",
            ta: "உள் ஒலி சென்சார்களால் தூண்டப்பட்ட நிகழ்வுகள். நேரடி வரைபடத்தில் கண்டறிதல்களைப் பார்த்து உறுதிப்படுத்தவும்.",
        },
        "alerts.csv": { en: "Download CSV", si: "CSV බාගන්න", ta: "CSV பதிவிறக்கு" },
        "alerts.tileInf": { en: "RPW INFECTED", si: "කුරුමිණියා ආසාදිත", ta: "கூன்வண்டு பாதிப்பு" },
        "alerts.tileOff": { en: "NOT CONNECTED", si: "සම්බන්ධ නැත", ta: "இணைக்கப்படவில்லை" },
        "alerts.tileBat": { en: "LOW BATTERY", si: "බැටරිය අඩුයි", ta: "பேட்டரி குறைவு" },
        "alerts.chipAll": { en: "All", si: "සියල්ල", ta: "அனைத்தும்" },
        "alerts.searchPh": {
            en: "Filter alerts by palm ID...",
            si: "ගස් ID අනුව අනතුරු ඇඟවීම් පෙරන්න...",
            ta: "மர ID மூலம் எச்சரிக்கைகளை வடிகட்டு...",
        },
        "alerts.emptyTitle": { en: "No alerts matching criteria", si: "නිර්ණායකවලට ගැළපෙන අනතුරු ඇඟවීම් නැත", ta: "பொருந்தும் எச்சரிக்கைகள் எதுவும் இல்லை" },
        "alerts.emptyText": {
            en: "All checked sensors are reporting normal baseline metrics.",
            si: "පරීක්ෂා කළ සියලුම සංවේදක සාමාන්‍ය අගයන් වාර්තා කරයි.",
            ta: "சோதிக்கப்பட்ட அனைத்து சென்சார்களும் இயல்பான அளவுகளைக் காட்டுகின்றன.",
        },
        "alerts.reviewed": { en: "Reviewed", si: "සමාලෝචිත", ta: "பார்க்கப்பட்டது" },
        "alerts.locate": { en: "Locate", si: "සොයන්න", ta: "இடத்தைக் காட்டு" },
        "alerts.unmark": { en: "Unmark", si: "සලකුණ ඉවත් කරන්න", ta: "குறியை நீக்கு" },
        "alerts.markReviewed": { en: "Mark reviewed", si: "සමාලෝචිත ලෙස සලකුණු කරන්න", ta: "பார்க்கப்பட்டதாகக் குறி" },

        "alert.infTitle": { en: "RPW detected on {id}", si: "{id} හි කුරුමිණියා හඳුනාගැනිණි", ta: "{id} இல் கூன்வண்டு கண்டறியப்பட்டது" },
        "alert.infValue": { en: "Larvae feeding pattern detected", si: "කීටයන් කෑමේ රටාව හඳුනාගැනිණි", ta: "புழுக்கள் உண்ணும் முறை கண்டறியப்பட்டது" },
        "alert.infSub": {
            en: "Battery {bat} · Needs field inspection",
            si: "බැටරිය {bat} · ක්ෂේත්‍ර පරීක්ෂාවක් අවශ්‍යයි",
            ta: "பேட்டரி {bat} · கள ஆய்வு தேவை",
        },
        "alert.offTitle": { en: "Sensor disconnected on {id}", si: "{id} හි සංවේදකය විසන්ධි විය", ta: "{id} இல் சென்சார் துண்டிக்கப்பட்டது" },
        "alert.offValue": { en: "No telemetry received", si: "දත්ත ලැබී නැත", ta: "தரவு எதுவும் பெறப்படவில்லை" },
        "alert.offSub": {
            en: "Sensor {node} offline · Check wireless or cable connection",
            si: "සංවේදකය {node} නොබැඳි · රැහැන් රහිත හෝ කේබල් සම්බන්ධතාව පරීක්ෂා කරන්න",
            ta: "சென்சார் {node} இணைப்பில் இல்லை · வயர்லெஸ் அல்லது கேபிள் இணைப்பைச் சரிபார்க்கவும்",
        },
        "alert.offTime": { en: "Offline", si: "නොබැඳි", ta: "இணைப்பில்லை" },
        "alert.batTitle": { en: "Low battery on sensor {node}", si: "සංවේදකය {node} හි බැටරිය අඩුයි", ta: "சென்சார் {node} இல் பேட்டரி குறைவு" },
        "alert.batValue": { en: "Battery at {bat}", si: "බැටරිය {bat}", ta: "பேட்டரி {bat}" },
        "alert.batSub": {
            en: "Palm {id} · Needs inspection or recharge",
            si: "ගස {id} · පරීක්ෂාවක් හෝ නැවත ආරෝපණයක් අවශ්‍යයි",
            ta: "மரம் {id} · ஆய்வு அல்லது மீள் சார்ஜ் தேவை",
        },
        "alert.faultTitle": { en: "{status} on {id}", si: "{id} හි {status}", ta: "{id} இல் {status}" },
        "alert.faultSub": {
            en: "Node {node} is alive but the last session failed",
            si: "නෝඩය {node} ක්‍රියාත්මක නමුත් අවසන් වාරය අසාර්ථක විය",
            ta: "நோட் {node} இயங்குகிறது, ஆனால் கடைசி அமர்வு தோல்வியடைந்தது",
        },

        // ---------- About us ----------
        "about.titleA": { en: "About", si: "අප", ta: "எங்களைப்" },
        "about.titleB": { en: "Us", si: "ගැන", ta: "பற்றி" },
        "about.tag": {
            en: "Kuru Kuru – Innovation Rooted in Nature, Driven by Technology.",
            si: "Kuru Kuru – සොබාදහමේ මුල් බැසගත්, තාක්ෂණයෙන් මෙහෙයවන නවෝත්පාදනය.",
            ta: "Kuru Kuru – இயற்கையில் வேரூன்றி, தொழில்நுட்பத்தால் இயக்கப்படும் புத்தாக்கம்.",
        },
        "about.whoTitle": { en: "Who we are", si: "අපි කවුද", ta: "நாங்கள் யார்" },
        "about.whoP1": {
            en: "We are Team Kuru Kuru, a team of four Electronic and Telecommunication Engineering undergraduates from General Sir John Kotelawala Defence University (KDU): Induwari, Veenavee, Yahadasuni and Janitha.",
            si: "අපි Kuru Kuru කණ්ඩායමයි. ජෙනරාල් ශ්‍රීමත් ජෝන් කොතලාවල ආරක්ෂක විශ්වවිද්‍යාලයේ (KDU) ඉලෙක්ට්‍රොනික සහ විදුලි සංදේශ ඉංජිනේරු උපාධි අපේක්ෂකයන් හතර දෙනෙකුගෙන් යුත් කණ්ඩායමකි: ඉඳුවරී, වීණාවී, යහදසුනි සහ ජනිත.",
            ta: "நாங்கள் Kuru Kuru குழு. ஜெனரல் சர் ஜோன் கொத்தலாவல பாதுகாப்பு பல்கலைக்கழகத்தின் (KDU) மின்னணு மற்றும் தொலைத்தொடர்பு பொறியியல் இளங்கலை மாணவர்கள் நால்வர் கொண்ட குழு: இந்துவரி, வீணாவீ, யஹதசுனி மற்றும் ஜனித.",
        },
        "about.whoP2": {
            en: "United by a shared passion for innovation and a desire to make a meaningful difference, we set out to explore how technology can address real-world agricultural challenges.",
            si: "නවෝත්පාදනය කෙරෙහි පොදු ආශාවකින් සහ අර්ථවත් වෙනසක් කිරීමේ අභිලාෂයෙන් එක්ව, සැබෑ ලෝකයේ කෘෂිකාර්මික අභියෝගවලට තාක්ෂණයෙන් විසඳුම් සෙවීමට අපි පිටත් වූයෙමු.",
            ta: "புத்தாக்கத்தின் மீதான பொதுவான ஆர்வத்தாலும் அர்த்தமுள்ள மாற்றத்தை ஏற்படுத்தும் விருப்பத்தாலும் ஒன்றிணைந்து, உண்மையான விவசாய சவால்களுக்குத் தொழில்நுட்பம் எவ்வாறு தீர்வு காணலாம் என்பதை ஆராயத் தொடங்கினோம்.",
        },
        "about.probTitle": { en: "The problem and our solution", si: "ගැටලුව සහ අපගේ විසඳුම", ta: "பிரச்சினையும் எங்கள் தீர்வும்" },
        "about.probP1": {
            en: "Our journey focuses on one of the major threats to coconut cultivation: the Red Palm Weevil (RPW). Often hidden within the trunk of a palm, its presence can go unnoticed until considerable damage has already occurred. We believe that protecting coconut palms begins with identifying the problem before it is too late.",
            si: "අපගේ ගමන පොල් වගාවට ඇති ප්‍රධාන තර්ජනයක් වන රතු කුරුමිණියා (RPW) කෙරෙහි අවධානය යොමු කරයි. බොහෝ විට ගසේ කඳ තුළ සැඟවී සිටින නිසා, සැලකිය යුතු හානියක් සිදු වන තුරු එහි පැවැත්ම නොදැනී යා හැක. පොල් ගස් ආරක්ෂා කිරීම ආරම්භ වන්නේ ප්‍රමාද වීමට පෙර ගැටලුව හඳුනාගැනීමෙන් බව අපි විශ්වාස කරමු.",
            ta: "எங்கள் பயணம் தென்னை சாகுபடிக்கான முக்கிய அச்சுறுத்தல்களில் ஒன்றான சிவப்புக் கூன்வண்டில் (RPW) கவனம் செலுத்துகிறது. பெரும்பாலும் மரத்தண்டுக்குள் மறைந்திருப்பதால், கணிசமான சேதம் ஏற்படும் வரை அதன் இருப்பு கவனிக்கப்படாமல் போகலாம். தாமதமாவதற்கு முன் பிரச்சினையைக் கண்டறிவதில்தான் தென்னைகளைப் பாதுகாப்பது தொடங்குகிறது என்று நாங்கள் நம்புகிறோம்.",
        },
        "about.probP2": {
            en: "Through our project, <b>Distributed Sensor Network for Early Detection of Red Palm Weevil Infestation</b>, we are developing an intelligent monitoring solution that listens to the hidden activity within palm trunks. By combining piezoelectric sensing, machine learning and LoRa-based wireless communication, we aim to detect potential infestations at an early stage and provide timely alerts through a web-based monitoring platform.",
            si: "අපගේ <b>රතු කුරුමිණියා ආසාදනය කලින් හඳුනාගැනීම සඳහා බෙදාහරින ලද සංවේදක ජාලය</b> ව්‍යාපෘතිය හරහා, පොල් ගස් කඳ තුළ සැඟවුණු ක්‍රියාකාරකම්වලට සවන් දෙන බුද්ධිමත් නිරීක්ෂණ විසඳුමක් අපි සංවර්ධනය කරමින් සිටිමු. පීසෝ-විද්‍යුත් සංවේදනය, යන්ත්‍ර ඉගෙනීම සහ LoRa මත පදනම් වූ රැහැන් රහිත සන්නිවේදනය ඒකාබද්ධ කරමින්, ආසාදන කලින්ම හඳුනාගෙන වෙබ් පාදක නිරීක්ෂණ වේදිකාවක් හරහා නියමිත වේලාවට අනතුරු ඇඟවීම් ලබා දීම අපගේ අරමුණයි.",
            ta: "எங்கள் <b>சிவப்புக் கூன்வண்டு தாக்குதலை முன்கூட்டியே கண்டறிவதற்கான பரவலாக்கப்பட்ட சென்சார் வலையமைப்பு</b> திட்டத்தின் மூலம், தென்னை மரத்தண்டுகளுக்குள் மறைந்திருக்கும் செயல்பாட்டைக் கேட்கும் அறிவார்ந்த கண்காணிப்புத் தீர்வை உருவாக்கி வருகிறோம். பீசோஎலக்ட்ரிக் உணர்தல், இயந்திரக் கற்றல் மற்றும் LoRa அடிப்படையிலான வயர்லெஸ் தொடர்பை இணைத்து, தாக்குதல்களை ஆரம்ப நிலையிலேயே கண்டறிந்து இணைய அடிப்படையிலான கண்காணிப்புத் தளம் மூலம் சரியான நேரத்தில் எச்சரிக்கை வழங்குவதே எங்கள் நோக்கம்.",
        },
        "about.visionTitle": { en: "Our vision", si: "අපගේ දැක්ම", ta: "எங்கள் தொலைநோக்கு" },
        "about.visionP": {
            en: "But our vision goes beyond building a technological solution. It is about protecting valuable coconut resources, supporting the livelihoods of those who depend on them, and contributing to a more sustainable agricultural future.",
            si: "නමුත් අපගේ දැක්ම තාක්ෂණික විසඳුමක් ගොඩනැගීමෙන් ඔබ්බට යයි. එය වටිනා පොල් සම්පත් ආරක්ෂා කිරීම, ඒ මත යැපෙන අයගේ ජීවනෝපායට සහාය වීම සහ වඩාත් තිරසාර කෘෂිකාර්මික අනාගතයකට දායක වීම ගැනයි.",
            ta: "ஆனால் எங்கள் தொலைநோக்கு ஒரு தொழில்நுட்பத் தீர்வை உருவாக்குவதைத் தாண்டியது. இது மதிப்புமிக்க தென்னை வளங்களைப் பாதுகாப்பது, அவற்றைச் சார்ந்திருப்போரின் வாழ்வாதாரத்தை ஆதரிப்பது மற்றும் நிலையான விவசாய எதிர்காலத்திற்குப் பங்களிப்பது பற்றியது.",
        },
        "about.closing": {
            en: "Because every palm matters, and every early detection makes a difference.",
            si: "මන්ද සෑම ගසක්ම වැදගත් වන අතර, සෑම කලින් හඳුනාගැනීමක්ම වෙනසක් ඇති කරයි.",
            ta: "ஏனெனில் ஒவ்வொரு மரமும் முக்கியம், ஒவ்வொரு ஆரம்பக் கண்டறிதலும் மாற்றத்தை ஏற்படுத்துகிறது.",
        },
    };

    // ==================================================
    // Engine
    // ==================================================

    let current = "en";
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved && LANGS[saved]) current = saved;
    } catch (e) {
        // localStorage blocked: stay on English
    }

    // Look up a key in the current language. Falls back to English, then to the key itself.
    // vars replaces {name} in the text, e.g. t("notice.deleted", { id: "T001" })
    function t(key, vars) {
        const entry = STR[key];
        let text = entry ? entry[current] || entry.en : key;
        if (vars) {
            Object.keys(vars).forEach((k) => {
                text = text.split("{" + k + "}").join(vars[k]);
            });
        }
        return text;
    }

    // Show a status value (Healthy, Infected, ...) in the current language.
    function status(value) {
        return STR["status." + value] ? t("status." + value) : value;
    }

    // Show a user role (Admin, Field Officer) in the current language.
    function role(value) {
        return STR["role." + value] ? t("role." + value) : value;
    }

    // Replace every tagged text inside root (default: whole page).
    function apply(root) {
        root = root || document;
        root.querySelectorAll("[data-i18n]").forEach((el) => {
            el.textContent = t(el.getAttribute("data-i18n"));
        });
        root.querySelectorAll("[data-i18n-html]").forEach((el) => {
            el.innerHTML = t(el.getAttribute("data-i18n-html"));
        });
        root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
            el.placeholder = t(el.getAttribute("data-i18n-placeholder"));
        });
        root.querySelectorAll("[data-i18n-title]").forEach((el) => {
            el.title = t(el.getAttribute("data-i18n-title"));
        });
        root.querySelectorAll("[data-i18n-aria]").forEach((el) => {
            el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
        });
        root.querySelectorAll("[data-i18n-value]").forEach((el) => {
            // Only replace the "Click on map" hint, never a real coordinate
            const known = Object.keys(LANGS).map((l) => STR[el.getAttribute("data-i18n-value")][l]);
            if (!el.value || known.indexOf(el.value) !== -1) {
                el.value = t(el.getAttribute("data-i18n-value"));
            }
        });
        // Status <option>s: keep value in English, translate only the visible label
        root.querySelectorAll("select[data-i18n-status] option").forEach((opt) => {
            opt.textContent = status(opt.value);
        });

        if (root === document) {
            document.documentElement.lang = current;
            document.title = t("page.title");
        }
    }

    function syncPickers() {
        document.querySelectorAll("select.lang-select").forEach((sel) => {
            sel.value = current;
        });
    }

    function setLang(lang) {
        if (!LANGS[lang] || lang === current) return;
        current = lang;
        try {
            localStorage.setItem(STORAGE_KEY, lang);
        } catch (e) {
            // ignore
        }
        apply(document);
        syncPickers();
        document.dispatchEvent(new CustomEvent("kuru:langchange", { detail: { lang } }));
    }

    function getLang() {
        return current;
    }

    // Fill every <select class="lang-select"> with the languages and listen for changes.
    function initPickers() {
        document.querySelectorAll("select.lang-select").forEach((sel) => {
            sel.innerHTML = Object.keys(LANGS)
                .map((code) => `<option value="${code}">${LANGS[code]}</option>`)
                .join("");
            sel.value = current;
            sel.setAttribute("aria-label", t("lang.label"));
            sel.addEventListener("change", () => setLang(sel.value));
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        initPickers();
        apply(document);
    });

    window.I18N = { t, status, role, apply, setLang, getLang, LANGS };
})();
