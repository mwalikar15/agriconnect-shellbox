"""
imd_data.py
-----------
IMD Agrimet state & district code tables + reverse-geocoding lookup logic.
"""

from __future__ import annotations
import requests

# ── State codes ──────────────────────────────────────────────────────────────
STATE_CODES: dict[str, str] = {
    "A And N Islands": "31",
    "Andhra Pradesh": "01",
    "Arunachal Pradesh": "32",
    "Assam": "02",
    "Bihar": "03",
    "Chandigarh": "33",
    "Chhattisgarh": "23",
    "Dadra And Nagar Haveli": "34",
    "Daman And Diu": "36",
    "Delhi": "35",
    "Goa": "40",
    "Gujarat": "04",
    "Haryana": "05",
    "Himachal Pradesh": "06",
    "Jammu And Kashmir": "07",
    "Jharkand": "24",
    "Karnataka": "08",
    "Kerala": "09",
    "Ladakh": "30",
    "Lakshadweep": "37",
    "Madhya Pradesh": "10",
    "Maharashtra": "11",
    "Manipur": "12",
    "Meghalaya": "13",
    "Mizoram": "38",
    "Nagaland": "14",
    "Odisha": "15",
    "Puducherry": "39",
    "Punjab": "16",
    "Rajasthan": "17",
    "Sikkim": "22",
    "Tamil Nadu": "18",
    "Telangana": "26",
    "Tripura": "19",
    "Uttarakhand": "25",
    "Uttar Pradesh": "20",
    "West Bengal": "21",
}

# ── District codes keyed by state code ───────────────────────────────────────
DISTRICT_CODES: dict[str, dict[str, str]] = {
    "31": {
        "Nicobar": "3101", "North And Middle Andaman": "3102", "South Andaman": "3103",
    },
    "01": {
        "Alluri Sitharama Raju": "0147", "Anakapalli": "0148", "Anantpur": "0111",
        "Annamayya": "0149", "Bapatla": "0150", "Chittoor": "0113", "East Godavari": "0104",
        "Eluru": "0151", "Guntur": "0107", "Kadapa (Y.S.R)": "0112", "Kakinada": "0152",
        "Konaseema": "0153", "Krishna": "0106", "Kurnool": "0110", "Nandyal": "0154",
        "Nellore": "0109", "NTR": "0155", "Palnadu": "0156", "Parvathipuram Manyam": "0157",
        "Prakasam": "0108", "Srikakulam": "0101", "Srisathyasai": "0158", "Tirupathi": "0159",
        "Visakhapatnam": "0103", "Vizianagaram": "0102", "West Godavari": "0105",
    },
    "32": {
        "Anjaw": "3216", "Changlang": "3213", "East Kameng": "3203", "East Siang": "3208",
        "Kra Daadi": "3218", "Kurung Kumey": "3215", "Lohit": "3210", "Longding": "3217",
        "Lower Dibang Valley": "3214", "Lower Subansiri": "3205", "Namsai": "3219",
        "Papumpare": "3206", "Siang": "3220", "Tawang": "3201", "Tirap": "3212",
        "Upper Dibang Valley": "3211", "Upper Siang": "3209", "Upper Subansiri": "3204",
        "West Kameng": "3202", "West Siang": "3207",
    },
    "02": {
        "Baksa": "0225", "Barpeta": "0207", "Biswanath": "0233", "Bongaigaon": "0219",
        "Cachar": "0201", "Charaideo": "0234", "Chirang": "0226", "Darrang": "0208",
        "Dhemaji": "0220", "Dhubri": "0204", "Dibrugarh": "0214", "Dima-Hasao": "0216",
        "Goalpara": "0203", "Golaghat": "0218", "Hailakandi": "0222", "Hojai": "0228",
        "Jorhat": "0211", "Kamrup": "0206", "Kamrup Metropolitan": "0227",
        "Karbi Anglong": "0215", "Karimganj": "0202", "Kokrajhar": "0205",
        "Lakhimpur": "0213", "Majuli": "0229", "Marigaon": "0221", "Nagaon": "0210",
        "Nalbari": "0217", "Sibasagar": "0212", "Sonitpur": "0209",
        "South Salmara Mancachar": "0231", "Tinsukia": "0223", "Udalguri": "0224",
        "West Karbi Anglong": "0232",
    },
    "03": {
        "Araria": "0334", "Arwal": "0338", "Aurangabad": "0306", "Banka": "0321",
        "Begusarai": "0318", "Bhagalpur": "0320", "Bhojpur": "0303", "Buxar": "0328",
        "Darbhanga": "0315", "East Champaran": "0310", "Gaya": "0305", "Gopalganj": "0309",
        "Jamui": "0332", "Jehanabad": "0330", "Kaimur": "0329", "Katihar": "0327",
        "Khagaria": "0319", "Kishanganj": "0333", "Lakhisarai": "0323", "Madhepura": "0312",
        "Madhubani": "0316", "Munger": "0322", "Muzzaffarpur": "0336", "Nalanda": "0302",
        "Nawada": "0331", "Patna": "0301", "Purnea": "0326", "Rohtas": "0304",
        "Saharsa": "0325", "Samastipur": "0317", "Saran": "0307", "Sheikhpura": "0324",
        "Sheohar": "0337", "Sitamarhi": "0314", "Siwan": "0308", "Supaul": "0335",
        "Vaishali": "0313", "West Champaran": "0311",
    },
    "33": {},
    "23": {
        "Balod": "2319", "Baloda Bazar": "2322", "Balrampur": "2326", "Bastar": "2307",
        "Bemetara": "2320", "Bijapur": "2317", "Bilaspur": "2310",
        "Dakshin Bastar Dantewada": "2309", "Dhamtari": "2303", "Durg": "2304",
        "Garaiband": "2323", "Janjgir-Champa": "2311", "Jashpur": "2316",
        "Kabeerdham": "2306", "Kondagaon": "2324", "Korba": "2312", "Korea": "2314",
        "Mahasamund": "2302", "Mungeli": "2321", "Narayanpur": "2318", "Raigarh": "2315",
        "Raipur": "2301", "Rajnandgaon": "2305", "Sukma": "2325", "Surajpur": "2327",
        "Surguja": "2313", "Uttar Bastar Kanker": "2308",
    },
    "35": {
        "Central Delhi (Daryaganj)": "3506", "North Delhi (Narela)": "3502",
        "North West Delhi (Kanjhawala)": "3501", "South West Delhi (Dwarka)": "3508",
    },
    "04": {
        "Ahmedabad": "0401", "Amreli": "0413", "Anand": "0425", "Aravalli": "0421",
        "Banas Kantha": "0402", "Bharuch": "0404", "Bhavnagar": "0414", "Botad": "0423",
        "Chhota Udaipur": "0429", "Dahod": "0424", "Dangs": "0406",
        "Devbhoomi Dwarka": "0430", "Gandhinagar": "0407", "Gir Somnath": "0433",
        "Jamnagar": "0415", "Junagadh": "0416", "Kachchh": "0417", "Kheda": "0408",
        "Mahesana": "0409", "Mahisagar": "0431", "Morbi": "0432", "Narmada": "0428",
        "Navsari": "0422", "Panch Mahal": "0410", "Patan": "0427", "Porbandar": "0426",
        "Rajkot": "0418", "Sabar Kantha": "0411", "Surat": "0412", "Surendranagar": "0419",
        "Tapi": "0420", "Vadodara": "0403", "Valsad": "0405",
    },
    "05": {
        "Ambala": "0510", "Bhiwani": "0503", "Charkhi-Dadari": "0524", "Faridabad": "0507",
        "Fatehabad": "0519", "Gurgaon": "0506", "Hisar": "0501", "Jhajjar": "0521",
        "Jind": "0511", "Kaithal": "0514", "Karnal": "0508", "Kurukshetra": "0509",
        "Mahendragarh": "0512", "Mewat": "0522", "Palwal": "0523", "Panchkula": "0520",
        "Panipat": "0515", "Rewari": "0518", "Rohtak": "0504", "Sirsa": "0502",
        "Sonipat": "0505", "Yamunanagar": "0517",
    },
    "06": {
        "Bilaspur HP": "0601", "Chamba": "0602", "Hamirpur HP": "0603", "Kangra": "0604",
        "Kinnaur": "0605", "Kulu": "0606", "Lahaul and Spiti": "0612", "Mandi": "0607",
        "Shimla": "0608", "Sirmaur": "0609", "Solan": "0610", "Una": "0611",
    },
    "07": {
        "Anantnag": "0701", "Badgam": "0704", "Bandipore": "0715", "Baramulla": "0705",
        "Doda": "0712", "Ganderbal": "0721", "Jammu": "0710", "Kathua": "0711",
        "Kishtwar": "0720", "Kulgam": "0716", "Kupwara": "0706", "Pulwama": "0702",
        "Punch": "0713", "Rajouri": "0714", "Ramban": "0717", "Reasi": "0718",
        "Samba": "0719", "Shopian": "0722", "Srinagar": "0703", "Udhampur": "0709",
    },
    "24": {
        "Bokaro": "2401", "Chatra": "2402", "Deoghar": "2403", "Dhanbad": "2404",
        "Dumka": "2405", "East Singhbhum": "2406", "Garhwa": "2407", "Giridih": "2408",
        "Godda": "2409", "Gumla": "2410", "Hazaribagh": "2411", "Jamtara": "2412",
        "Khunti": "2423", "Koderma": "2413", "Latehar": "2414", "Lohardaga": "2415",
        "Pakur": "2416", "Palamu": "2417", "Ramgarh": "2424", "Ranchi": "2418",
        "Sahibganj": "2419", "Seraikella Kharsawan": "2420", "Simdega": "2421",
        "West Singhbhum": "2422",
    },
    "08": {
        "Bagalkote": "0822", "Ballari": "0803", "Belagavi": "0802", "Bengaluru Rural": "0801",
        "Bengaluru Urban": "0821", "Bidar": "0804", "Chamarajanagar": "0823",
        "Chikkaballapur": "0828", "Chikkamagaluru": "0806", "Chitradurga": "0807",
        "Dakshina Kannada": "0808", "Davanagere": "0824", "Dharwad": "0809",
        "Gadag": "0825", "Hassan": "0811", "Haveri": "0826", "Kalaburgi": "0810",
        "Kodagu": "0812", "Kolar": "0813", "Koppal": "0827", "Mandya": "0814",
        "Mysuru": "0815", "Raichur": "0816", "Ramanagara": "0820", "Shivamogga": "0817",
        "Tumakuru": "0818", "Udupi": "0829", "Uttara Kannada": "0819", "Vijayapura": "0805",
        "Yadgir": "0830",
    },
    "09": {
        "Alappuzha": "0903", "Ernakulam": "0906", "Idukki": "0905", "Kannur": "0912",
        "Kasargod": "0914", "Kollam": "0915", "Kottayam": "0904", "Kozhikode": "0910",
        "Malappuram": "0909", "Palakkad": "0908", "Pathanamthitta": "0913",
        "Thiruvananthapuram": "0901", "Thrissur": "0907", "Wayanad": "0911",
    },
    "30": {
        "Kargil": "0708", "Ladakh (Leh)": "0707",
    },
    "10": {
        "Agar Malwa": "1012", "Alirajpur": "1096", "Anuppur": "1058", "Ashoknagar": "1097",
        "Balaghat": "1008", "Barwani": "1099", "Betul": "1009", "Bhind": "1019",
        "Bhopal": "1044", "Burhanpur": "1098", "Chhatarpur": "1041", "Chhindwara": "1010",
        "Damoh": "1002", "Datia": "1039", "Dewas": "1030", "Dhar": "1033",
        "Dindori": "1056", "East Nimar": "1007", "Guna": "1022", "Gwalior": "1020",
        "Harda": "1061", "Indore": "1031", "Jabalpur": "1003", "Jhabua": "1034",
        "Katni": "1055", "Mandla": "1004", "Mandsaur": "1029", "Morena": "1025",
        "Narmadapuram": "1005", "Narsinghpur": "1006", "Neemuch": "1060", "Panna": "1042",
        "Raisen": "1045", "Rajgarh": "1024", "Ratlam": "1028", "Rewa": "1035",
        "Sagar": "1001", "Satna": "1036", "Sehore": "1043", "Seoni": "1011",
        "Shahdol": "1038", "Shajapur": "1026", "Sheopur": "1059", "Shivpuri": "1021",
        "Sidhi": "1037", "Singrauli": "1095", "Tikamgarh": "1040", "Ujjain": "1027",
        "Umaria": "1057", "Vidisha": "1023", "West Nimar": "1032",
    },
    "11": {
        "Ahmednagar": "1109", "Akola": "1123", "Amravati": "1124", "Beed": "1118",
        "Bhandara": "1128", "Buldhana": "1122", "Chandrapur": "1129",
        "Chhatrapati Sambhajinagar": "1115", "Dharashiv": "1120", "Dhule": "1107",
        "Gadchiroli": "1130", "Gondia": "1134", "Hingoli": "1131", "Jalgaon": "1108",
        "Jalna": "1116", "Kolhapur": "1114", "Latur": "1121", "Nagpur": "1127",
        "Nanded": "1119", "Nandurbar": "1132", "Nashik": "1106", "Palghar": "1136",
        "Parbhani": "1117", "Pune": "1110", "Raigad": "1103", "Ratnagiri": "1104",
        "Sangli": "1112", "Satara": "1111", "Sindhudurg": "1105", "Solapur": "1113",
        "Thane": "1102", "Wardha": "1126", "Washim": "1133", "Yavatmal": "1125",
    },
    "12": {
        "Bishnupur": "1207", "Chandel": "1204", "Churachandpur": "1203",
        "Imphal-East": "1208", "Imphal-West": "1209", "JIRIBAM": "1210",
        "Kakching": "1211", "Kamjong": "1212", "Kangpokpi": "1213", "Noney": "1214",
        "Pherzawl": "1215", "Senapati": "1201", "Tamenglong": "1202",
        "Tengnoupal": "1216", "Thoubal": "1206", "Ukhrul": "1205",
    },
    "13": {
        "East Garo Hills": "1305", "East Jaintia Hills": "1304", "East Khasi Hills": "1302",
        "North Garo Hills": "1309", "Ri Bhoi": "1301", "South Garo Hills": "1307",
        "South West Garo Hills": "1310", "South West Khasi Hills": "1311",
        "West Garo Hills": "1306", "West Jaintia Hills": "1308", "West Khasi Hills": "1303",
    },
    "38": {
        "Aizawl": "3801", "Champhai": "3805", "Kolasib": "3803", "Lawngtlai": "3802",
        "Lunglei": "3804", "Mamit": "3808", "Saiha": "3806", "Serchhip": "3807",
    },
    "14": {
        "Dimapur": "1408", "Kiphire": "1409", "Kohima": "1401", "Longleng": "1410",
        "Mokokchung": "1403", "Mon": "1402", "Peren": "1411", "Phek": "1404",
        "Tuensang": "1405", "Wokha": "1406", "Zunheboto": "1407",
    },
    "15": {
        "Angul": "1519", "Balangir": "1502", "Balasore": "1501", "Bargarh": "1528",
        "Bhadrak": "1514", "Boudh": "1525", "Cuttack": "1503", "Deogarh": "1529",
        "Dhenkanal": "1504", "Gajapati": "1520", "Ganjam": "1505",
        "Jagatsinghpur": "1516", "Jajpur": "1517", "Jharsuguda": "1530",
        "Kalahandi": "1506", "Kandhamal": "1531", "Kendrapara": "1518",
        "Keonjhar": "1507", "Khordha": "1526", "Koraput": "1508", "Malkangiri": "1522",
        "Mayurbhanj": "1509", "Nabarangpur": "1523", "Nayagarh": "1527",
        "Nuapada": "1521", "Puri": "1511", "Rayagada": "1524", "Sambalpur": "1512",
        "Subarnapur": "1515", "Sundargarh": "1513",
    },
    "39": {
        "Karaikal": "3903", "Puducherry": "3901",
    },
    "16": {
        "Amritsar": "1605", "Barnala": "1619", "Bhatinda": "1608", "Faridkot": "1612",
        "Fatehgarh Sahib": "1614", "Fazilka": "1623", "Ferozepur": "1604",
        "Gurdaspur": "1606", "Hoshiarpur": "1601", "Jalandhar": "1602",
        "Kapurthala": "1607", "Ludhiana": "1603", "Mansa": "1613", "Moga": "1616",
        "Pathankot": "1622", "Patiala": "1609", "Rupnagar": "1611",
        "Sahibzada Ajit Singh Nagar": "1615", "Sangrur": "1610",
        "Shahid Bhagat Singh Nagar": "1621", "Shri Mukatsar Sahib": "1617",
        "Tarn Taran": "1620",
    },
    "17": {
        "Ajmer": "1701", "Alwar": "1702", "Banswara": "1703", "Baran": "1735",
        "Barmer": "1704", "Bharatpur": "1705", "Bhilwara": "1706", "Bikaner": "1707",
        "Bundi": "1708", "Chittorgarh": "1709", "Churu": "1727", "Dausa": "1732",
        "Dholpur": "1710", "Dungarpur": "1711", "Hanumangarh": "1730", "Jaipur": "1713",
        "Jaisalmer": "1714", "Jalore": "1715", "Jhalawar": "1716", "Jhunjhunu": "1717",
        "Jodhpur": "1718", "Karauli": "1734", "Kota": "1719", "Nagaur": "1720",
        "Pali": "1721", "Pratapgarh": "1729", "Rajsamand": "1733",
        "Sawai Madhopur": "1722", "Sikar": "1723", "Sirohi": "1724",
        "Sri Ganganagar": "1712", "Tonk": "1725", "Udaipur": "1726",
    },
    "22": {
        "Gyalshing(West District)": "2204", "Namchi(South District)": "2203",
    },
    "18": {
        "Ariyalur": "1830", "Chengalpattu": "1833", "Chennai": "1829",
        "Coimbatore": "1806", "Cuddalore": "1802", "Dharmapuri": "1805",
        "Dindigul": "1821", "Erode": "1807", "Kallakkurichi": "1834",
        "Kancheepuram": "1801", "Kanniyakumari": "1815", "Karur": "1819",
        "Krishnagiri": "1831", "Madurai": "1811", "Mayiladuthurai": "1835",
        "Nagapattinam": "1825", "Namakkal": "1818", "Perambalur": "1820",
        "Pudukkottai": "1809", "Ramanathapuram": "1812", "Ranippettai": "1836",
        "Salem": "1804", "Sivagangai": "1826", "Tenkasi": "1837", "Thanjavur": "1810",
        "Theni": "1824", "The Nilgiris": "1814", "Thiruvarur": "1822",
        "Thoothukudi": "1828", "Tiruchirappalli": "1808", "Tirunelveli": "1813",
        "Tiruppattur": "1838", "Tiruppur": "1832", "Tiruvallur": "1816",
        "Tiruvannamalai": "1827", "Vellore": "1803", "Villupuram": "1823",
        "Virudhunagar": "1817",
    },
    "26": {
        "Adilabad": "0123", "Badradri": "0124", "Jagtiyal": "0125", "Jangoan": "0126",
        "Jayashankar": "0127", "Jogulambha": "0128", "Kamareddy": "0129",
        "Karimnagar": "0122", "Khammam": "0121", "Kumurambheem": "0130",
        "Mahabubabad": "0131", "Mahabubnagar": "0118", "Mancherial": "0132",
        "Medak": "0117", "Medchal": "0133", "Nagarkurnool": "0134", "Nalgonda": "0119",
        "Nirmal": "0135", "Nizamabad": "0116", "Peddapalli": "0136",
        "RajannaSircilla": "0137", "Rangareddy": "0114", "Sangareddy": "0138",
        "Siddipet": "0139", "Suryapet": "0140", "Vikarabad": "0141",
        "Wanaparthy": "0142", "Warangal Rural": "0120", "Warangal Urban": "0143",
        "Yadadri": "0144",
    },
    "19": {
        "Dhalai": "1903", "Gomati": "1908", "Khowai": "1906", "NorthTripura": "1904",
        "Sipahijala": "1907", "SouthTripura": "1902", "Unakoti": "1905",
        "WestTripura": "1901",
    },
    "25": {
        "Almora": "2501", "Bageshwar": "2502", "Chamoli": "2503", "Champawat": "2504",
        "Dehradun": "2505", "Haridwar": "2506", "Nainital": "2507",
        "Pauri Garhwal": "2508", "Pithoragarh": "2509", "Rudraprayag": "2510",
        "Tehri Garhwal": "2511", "Udham Singh Nagar": "2512", "Uttarkashi": "2513",
    },
    "20": {
        "Agra": "2008", "Aligarh": "2006", "Ambedkar Nagar": "2080", "Amethi": "2087",
        "Amroha": "2066", "Auraiya": "2068", "Ayodhya": "2043", "Azamgarh": "2036",
        "Baghpat": "2062", "Bahraich": "2045", "Ballia": "2032", "Balrampur": "2081",
        "Banda": "2027", "Barabanki": "2048", "Bareilly": "2011", "Basti": "2035",
        "Bijnor": "2015", "Budaun": "2012", "Bulandshahar": "2005", "Chandauli": "2072",
        "Chitrakoot": "2071", "Deoria": "2034", "Etah": "2010", "Etawah": "2019",
        "Farrukhabad": "2018", "Fatehpur": "2021", "Firozabad": "2065",
        "Gautam Buddha Nagar": "2063", "Ghaziabad": "2004", "Ghazipur": "2031",
        "Gonda": "2044", "Gorakhpur": "2033", "Hamirpur": "2026", "Hapur": "2085",
        "Hardoi": "2041", "Hathras": "2064", "Jalaun": "2025", "Jaunpur": "2030",
        "Jhansi": "2024", "Kannauj": "2067", "Kanpur dehat": "2083",
        "Kanpur Nagar": "2020", "Kanshiram Nagar": "2088", "Kaushambi": "2069",
        "Kushi Nagar (Padrauna)": "2077", "Lakhimpur Kheri": "2042", "Lalitpur": "2023",
        "Lucknow": "2037", "Maharajganj": "2076", "Mahoba": "2070", "Mainpuri": "2009",
        "Mathura": "2007", "Mau": "2075", "Meerut": "2003", "Mirzapur": "2029",
        "Moradabad": "2016", "Muzaffarnagar": "2002", "Pilibhit": "2014",
        "Pratapgarh": "2047", "Prayagraj": "2022", "Raebareli": "2039", "Rampur": "2017",
        "Saharanpur": "2001", "Sambhal": "2086", "Sant Kabir Nagar": "2079",
        "Sant Ravidas Nagar": "2074", "Shahjahanpur": "2013", "Shamali": "2084",
        "Shravasti": "2082", "Siddharth Nagar": "2078", "Sitapur": "2040",
        "Sonbhadra": "2073", "Sultanpur": "2046", "Unnao": "2038", "Varanasi": "2028",
    },
    "21": {
        "Alipurduar": "2104", "Bankura": "2114", "Birbhum": "2113", "Cooch Bihar": "2103",
        "Dakshin Dinajpur": "2119", "Darjeeling": "2101", "Hooghly": "2111",
        "Howrah": "2110", "Jalpaiguri": "2102", "Jhargram": "2122", "Kalimpong": "2123",
        "Malda": "2105", "Murshidabad": "2106", "Nadia": "2107",
        "North 24 Parganas": "2108", "Paschim Bardhaman": "2124",
        "Paschim Medinipur": "2116", "Purba Bardhaman": "2112",
        "Purba Medinipur": "2117", "Purulia": "2115", "South 24 Parganas": "2109",
        "Uttar Dinajpur": "2118",
    },
}

# ── OSM → IMD state name mapping ─────────────────────────────────────────────
OSM_STATE_TO_IMD: dict[str, str] = {
    "andaman and nicobar islands": "A And N Islands",
    "andhra pradesh": "Andhra Pradesh",
    "arunachal pradesh": "Arunachal Pradesh",
    "assam": "Assam",
    "bihar": "Bihar",
    "chandigarh": "Chandigarh",
    "chhattisgarh": "Chhattisgarh",
    "dadra and nagar haveli and daman and diu": "Dadra And Nagar Haveli",
    "dadra and nagar haveli": "Dadra And Nagar Haveli",
    "daman and diu": "Daman And Diu",
    "delhi": "Delhi",
    "national capital territory of delhi": "Delhi",
    "goa": "Goa",
    "gujarat": "Gujarat",
    "haryana": "Haryana",
    "himachal pradesh": "Himachal Pradesh",
    "jammu and kashmir": "Jammu And Kashmir",
    "jharkhand": "Jharkand",
    "karnataka": "Karnataka",
    "kerala": "Kerala",
    "ladakh": "Ladakh",
    "lakshadweep": "Lakshadweep",
    "madhya pradesh": "Madhya Pradesh",
    "maharashtra": "Maharashtra",
    "manipur": "Manipur",
    "meghalaya": "Meghalaya",
    "mizoram": "Mizoram",
    "nagaland": "Nagaland",
    "odisha": "Odisha",
    "orissa": "Odisha",
    "puducherry": "Puducherry",
    "pondicherry": "Puducherry",
    "punjab": "Punjab",
    "rajasthan": "Rajasthan",
    "sikkim": "Sikkim",
    "tamil nadu": "Tamil Nadu",
    "telangana": "Telangana",
    "tripura": "Tripura",
    "uttarakhand": "Uttarakhand",
    "uttar pradesh": "Uttar Pradesh",
    "west bengal": "West Bengal",
}


# ── Helpers ───────────────────────────────────────────────────────────────────
def _normalise(name: str) -> str:
    return (
        name.lower()
        .strip()
        .replace(" district", "")
        .replace(" tehsil", "")
        .replace("  ", " ")
    )


def _find_district(state_code: str, osm_district: str) -> tuple[str | None, str | None]:
    """Three-tier fuzzy match: exact → substring → word-overlap (≥50%)."""
    districts = DISTRICT_CODES.get(state_code, {})
    if not districts or not osm_district:
        return None, None

    osm_norm = _normalise(osm_district)

    for name, code in districts.items():
        if _normalise(name) == osm_norm:
            return name, code

    for name, code in districts.items():
        n = _normalise(name)
        if osm_norm in n or n in osm_norm:
            return name, code

    osm_words = set(osm_norm.split())
    best_score, best_name, best_code = 0.0, None, None
    for name, code in districts.items():
        imd_words = set(_normalise(name).split())
        overlap = len(osm_words & imd_words)
        score = overlap / max(len(osm_words), len(imd_words))
        if score > best_score:
            best_score, best_name, best_code = score, name, code

    return (best_name, best_code) if best_score >= 0.5 else (None, None)


# ── Core lookup ───────────────────────────────────────────────────────────────
def lookup_imd_codes(latitude: float, longitude: float) -> dict:
    """
    Reverse-geocode (lat, lon) via Nominatim and return IMD state / district codes.
    Raises RuntimeError on network failure.
    """
    url = "https://nominatim.openstreetmap.org/reverse"
    params = {"lat": latitude, "lon": longitude, "format": "json", "zoom": 10, "addressdetails": 1}
    headers = {"User-Agent": "IMD-Agrimet-FastAPI/1.0"}

    try:
        resp = requests.get(url, params=params, headers=headers, timeout=10)
        resp.raise_for_status()
        payload = resp.json()
    except (requests.RequestException, ValueError) as exc:
        raise RuntimeError(f"Geocoding service unavailable: {exc}") from exc

    address = payload.get("address", {})

    osm_state = (
        address.get("state")
        or address.get("state_district")
        or address.get("region")
        or ""
    )
    imd_state_name = OSM_STATE_TO_IMD.get(osm_state.lower().strip())
    state_code = STATE_CODES.get(imd_state_name) if imd_state_name else None

    osm_district = (
        address.get("state_district")
        or address.get("county")
        or address.get("district")
        or address.get("city")
        or ""
    )
    imd_district_name, district_code = (
        _find_district(state_code, osm_district) if state_code else (None, None)
    )

    return {
        "latitude": latitude,
        "longitude": longitude,
        "osm_state": osm_state or None,
        "imd_state_name": imd_state_name,
        "state_code": state_code,
        "osm_district": osm_district or None,
        "imd_district_name": imd_district_name,
        "district_code": district_code,
    }
