/* Varjit: the topics.
 *
 * One word per line: name, other spellings and other names | where it is from.
 * The most obvious words come first, because she expects the words at the top.
 * Other names (bhindi for okra, bobbatlu for puran poli) belong on the same
 * line: they are one word to her and a way past her to you.
 *
 * The daily rota follows the order of TOPICS. Add new topics at the end.
 */

const MITHAI = `
gulab jamun, gulab jamoon, gulabjam
jalebi, jilebi, jilapi
rasgulla, rosogolla, roshogolla, rasagola, rasagulla, rosogulla, nolen gurer rosogolla | West Bengal and Odisha
laddu, ladoo, laddoo, ladu, laddus
barfi, burfi, barfee
kaju katli, kaju barfi, kaju burfi, kaju ki barfi
kheer
halwa, halva
rasmalai, roshmalai, rosomalai
peda, pedha, pede, mawa peda, doodh peda
gajar ka halwa, gajar halwa, carrot halwa, gajrela, gajar pak
soan papdi, son papdi, sohan papdi, patisa
Mysore pak, mysuru pak, ghee mysore pak | Karnataka
sandesh, shondesh, sondesh, nolen gurer sandesh | West Bengal
kulfi, matka kulfi, pista kulfi, kesar kulfi, mango kulfi
rabri, rabdi
modak, ukadiche modak | Maharashtra
motichoor laddu, motichoor ladoo, motichur laddu, motichoor
mishti doi, misti doi | West Bengal
kalakand | Rajasthan
payasam | South India
payesh, payes, nolen gurer payesh | West Bengal
malpua, malpoa, malpuwa
petha, agra petha | Agra
gujiya, gujia, pedakiya, perakiya, purukiya
ghevar, ghewar | Rajasthan
shrikhand | Gujarat and Maharashtra
besan laddu, besan ladoo, besan ke laddu
boondi laddu, boondi ladoo, bundi laddu
imarti, amriti, jhangiri, jangiri, jangri, jaangiri, omriti, jangry
boondi, bundi, meethi boondi
rajbhog | West Bengal
cham cham, chomchom, chum chum | Bengal
puran poli, holige, obbattu, bobbatlu, boli, polelu, bakshalu
balushahi, badusha, badushah, badhusha
moong dal halwa, moong dal ka halwa | Rajasthan
atte ka halwa, atta halwa, aate ka halwa, wheat halwa, godhumai halwa
suji halwa, sooji halwa, sheera, shira, sooji ka halwa
kesari bath, rava kesari, kesari bhath, kesari | South India
kala jamun, kalo jam, kala jam
phirni, firni
basundi | Maharashtra and Gujarat
falooda, faluda
chikki, kadalai mittai, shengdana chikki, kappalandi mittai
gajak, gazak | Madhya Pradesh and Uttar Pradesh
rewri, revdi, revri, rewdi
shahi tukda, shahi tukra
double ka meetha | Hyderabad
khubani ka meetha, qubani ka meetha, kubani ka meetha | Hyderabad
pantua, pantuya | West Bengal
langcha, lyangcha | Shaktigarh, West Bengal
ledikeni, lady kenny | West Bengal
lavang latika, labanga latika, launglata, lobongo lotika
chhena poda, chenna poda | Odisha
khaja, khasta khaja | Bihar and Odisha
milk cake, alwar ka mawa
nankhatai, naan khatai | Surat, Gujarat
shakkarpara, shakarpara, shankarpali, shankarpale, shakkarpare
karanji | Maharashtra
seviyan, sewai, sevai kheer, semiya payasam, vermicelli kheer, semai, sewaiyan, meethi seviyan
sheer khurma, sheer korma
badam halwa
badam katli, badam barfi, badam burfi
coconut barfi, nariyal barfi, nariyal ki barfi, narali vadi, thengai burfi, kobbari mithai, khopra barfi
coconut laddu, nariyal laddu, nariyal ke laddu, narkel naru, narkol naru, kobbari laddu, thengai laddu
besan barfi, besan ki barfi, besan burfi, besan chakki
rava laddu, rava ladoo, rava unde, suji laddu, sooji laddu
til laddu, til ke laddu, tilgul, ellu urundai, ellu unde, nuvvula laddu
gond laddu, gond ke laddu, dink laddu, dinkache ladoo, antina unde, gond pak, gundar pak
atta laddu, aate ke laddu, atte ke laddu
churma laddu, churma ladoo, churma | Rajasthan
mohanthal | Gujarat
ghari | Surat, Gujarat
sukhdi, gol papdi, gur papdi | Gujarat
adadiya, adadia | Kutch, Gujarat
doodhpak, dudhpak | Gujarat
kopra pak, topra pak, khopra pak | Gujarat
magas, magaj | Gujarat
ghughra | Gujarat
lapsi | Gujarat and Rajasthan
aamras
feni, sutarfeni, pheni
khajur pak, khajoor pak
khajur barfi, khajoor barfi, khajur burfi, khajoor roll, khajur roll
mawa kachori | Jodhpur, Rajasthan
dilkhushal | Rajasthan
malaiyo, makhan malai, nimish, daulat ki chaat | Varanasi, Lucknow and Delhi
malai gilori, malai paan | Lucknow
chandrakala
pinni | Punjab
panjiri | Punjab
dodha barfi, doda barfi, dodha, dhodha | Punjab
karah prashad, kada prasad, kadah prasad, kara prasad | Punjab
zarda, meethe chawal, zarda pulao
shufta | Kashmir
bal mithai | Almora, Uttarakhand
singori, singauri | Almora, Uttarakhand
arsa | Garhwal, Uttarakhand
sel roti | Sikkim and Darjeeling
khapse, khapsey | Ladakh and Sikkim
thekua, khajuria, thokwa | Bihar
tilkut, tilkoot | Gaya, Bihar
anarsa, anarse
parwal ki mithai, parwal mithai, potoler mishti | Bihar
khurma | Bihar
lai | Barh, Bihar
khurchan | Uttar Pradesh
mathura peda, mathura ke pede | Mathura, Uttar Pradesh
dharwad peda, dharwad pedha | Dharwad, Karnataka
kesar peda
malai barfi, malai burfi
kesar barfi, kesar burfi
kunda | Belagavi, Karnataka
karadantu | Gokak, Karnataka
chiroti, chirote | Karnataka and Maharashtra
mandige, mande | Belagavi, Karnataka
hayagreeva, hayagriva | Udupi, Karnataka
kashi halwa | Karnataka
bebinca, bibinca, bebinka | Goa
dodol, dodhol | Goa
patoleo, patoli | Goa
doce de grao | Goa
nevri, neureo | Goa
serradura | Goa
mangane, manganem | Goa
kulkul, kulkuls, kalkals | Goa
kakinada kaja, kakinada khaja | Kakinada, Andhra Pradesh
madatha kaja, madata kaja, tapeswaram kaja | Tapeswaram, Andhra Pradesh
bandar laddu | Machilipatnam, Andhra Pradesh
pootharekulu, putharekulu | Atreyapuram, Andhra Pradesh
ariselu, arisalu | Andhra Pradesh and Telangana
adhirasam, athirasam | Tamil Nadu
arisa pitha | Odisha
boorelu, burelu, poornalu, purnam boorelu | Andhra Pradesh
sunnundalu, sunnunda | Andhra Pradesh
gavvalu, bellam gavvalu | Andhra Pradesh
kajjikayalu, kajjikaya, karjikai | Andhra Pradesh and Karnataka
chalimidi | Andhra Pradesh
palathalikalu | Andhra Pradesh
malida, maleeda | Telangana
jouzi halwa, jauzi halwa | Hyderabad
badam ki jali | Hyderabad
gil e firdaus | Hyderabad
junnu, kharvas, ginnu
palkova, paalkova, palgova, pala kova, kova | Srivilliputhur, Tamil Nadu
theratti pal, thirattipal | Tamil Nadu
kozhukattai, kozhukkatta, kolukattai | Tamil Nadu and Kerala
sakkarai pongal, sweet pongal, chakkara pongal, sakkara pongal | Tamil Nadu
akkaravadisal, akkara adisil | Tamil Nadu
Tirunelveli halwa, nellai halwa | Tirunelveli, Tamil Nadu
Ashoka halwa, asoka halwa | Thanjavur, Tamil Nadu
paniyaram, kuzhi paniyaram | Tamil Nadu
susiyam, suyyam, sukhiyan, sugiyan, sukrunde, seeyam | South India
maladu, maa laddu, maa ladoo | Tamil Nadu
thaen mittai, then mittai, honey mittai | Tamil Nadu
panchamirtham, panjamirtham, panchamrit, panchamrut
seven cup burfi, seven cup cake, 7 cup burfi | South India
unniyappam, unni appam | Kerala
neyyappam, nei appam | Kerala
ada pradhaman, palada pradhaman, palada | Kerala
parippu pradhaman, parippu payasam | Kerala
ela ada, ila ada, elayappam, ilayappam | Kerala
sarkara varatti, sharkara varatti, sarkara upperi | Kerala
kinnathappam | Kerala
kalathappam | Kerala
vattayappam | Kerala
kumbilappam | Kerala
unnakaya, unnakai | Malabar, Kerala
muttamala | Malabar, Kerala
avalose unda | Kerala
ari unda, ariyunda | Kerala
churuttu | Kerala
Kozhikode halwa, kozhikodan halwa, calicut halwa | Kozhikode, Kerala
Karachi halwa, bombay halwa
mahim halwa, ice halwa | Mumbai
sohan halwa
habshi halwa | Delhi
lauki halwa, doodhi halwa, dudhi halwa, ghiya halwa
beetroot halwa
narali bhat, narali bhaat | the Konkan, Maharashtra
gul poli, tilgul poli | Maharashtra
satori, satorya | Maharashtra
kandi peda, kandi pedha | Satara, Maharashtra
alepak | Maharashtra
amba barfi, mango barfi, amba vadi, amba burfi | Maharashtra
patishapta | West Bengal
pitha, pithe
puli pithe, dudh puli, doodh puli, pithe puli | West Bengal
gokul pithe | West Bengal
til pitha | Assam
narikol laru, narikolor laru | Assam
poda pitha | Odisha
kakara pitha, kakara | Odisha
manda pitha | Odisha
jolbhora, jolbhora sandesh, jalbhara | Chandannagar, West Bengal
sarpuria, shorpuria | Krishnanagar, West Bengal
sarbhaja, shorbhaja, sarvaja | Krishnanagar, West Bengal
mihidana | Bardhaman, West Bengal
sitabhog | Bardhaman, West Bengal
joynagarer moa, jaynagarer moa, moa | Joynagar, West Bengal
kheer kadam, raskadam, khirkadam, rosh kodombo | West Bengal
khirmohan, kheer mohan | Odisha
lal mohan | West Bengal
manohara, monohora | Janai, West Bengal
kancha golla, kachagolla | West Bengal
danadar, danedar | West Bengal
jibe gaja, jibegoja, gaja | West Bengal
bhapa doi | West Bengal
kheer komola, kamala kheer | West Bengal
kamalabhog, komola bhog | West Bengal
nakuldana, nokuldana | West Bengal
kadma, kodma | West Bengal
batasha, batasa, bataasha
elaichi dana, ilaichi dana
mishri, misri
murabba, morobba
chhena jalebi, chhanar jilipi, chhana jalebi, chhena jilapi, chanar jilipi, paneer jalebi
chhena gaja | Odisha
chhena jhili | Nimapada, Odisha
rasabali | Kendrapara, Odisha
kheer sagar, khira sagara, khira sagar | Odisha
taler bora, taal er bora, taler bara | West Bengal
chak hao kheer, chakhao amubi, black rice kheer | Manipur
madhurjan thongba | Manipur
mawa bati | Madhya Pradesh
mawa jalebi, khoya jalebi | Madhya Pradesh
dehrori | Chhattisgarh
khurmi | Chhattisgarh
khoya barfi, mawa barfi, khoa barfi
pista barfi, pista burfi
anjeer barfi, anjeer burfi, anjeer roll
kaju roll, kaju pista roll
chocolate barfi, chocolate burfi
dry fruit barfi, dry fruit burfi
sabudana kheer
angoori rabdi, angoor rabri, angoor rabdi, angoori rasmalai, angoori
malai chop | West Bengal
chhana murki, chhena murki | West Bengal
chandrapuli, chandropuli | West Bengal
Tirupati laddu, srivari laddu | Tirupati, Andhra Pradesh
peanut laddu, shengdana laddu, moongfali laddu, pallila undalu, kadalai urundai
murmura laddu, pori urundai, murir moa, kurmure laddu, puffed rice laddu
urad dal laddu, urad laddu, ulundu urundai
moong dal laddu, moong laddu
dry fruit laddu, dry fruit ladoo
ragi laddu, ragi ladoo
methi laddu, methi ke laddu
rajgira laddu, ramdana laddu, rajgira chikki
besan halwa, besan ka halwa, besan sheera
kaddu ka halwa, pumpkin halwa, poosanikai halwa
anda halwa, ande ka halwa, egg halwa
chana dal halwa, chane ki dal ka halwa
singhara halwa, singhare ka halwa
moong dal barfi
rasamadhuri, rasmadhuri
gulab pak | Gujarat
kesar bati
makkan peda, arcot makkan peda | Arcot, Tamil Nadu
chocolate sandesh
ice cream
`;

const CITY = `
Mumbai, Bombay | Maharashtra
Delhi, New Delhi, Dilli | Delhi
Bengaluru, Bangalore | Karnataka
Kolkata, Calcutta | West Bengal
Chennai, Madras | Tamil Nadu
Hyderabad | Telangana
Pune, Poona | Maharashtra
Jaipur | Rajasthan
Lucknow | Uttar Pradesh
Ahmedabad, Amdavad | Gujarat
Kochi, Cochin | Kerala
Chandigarh | Punjab and Haryana
Varanasi, Banaras, Benares, Kashi | Uttar Pradesh
Udaipur | Rajasthan
Agra | Uttar Pradesh
Indore | Madhya Pradesh
Shimla, Simla | Himachal Pradesh
Surat | Gujarat
Nagpur | Maharashtra
Bhopal | Madhya Pradesh
Patna | Bihar
Mysuru, Mysore | Karnataka
Guwahati, Gauhati | Assam
Srinagar | Jammu and Kashmir
Amritsar | Punjab
Jodhpur | Rajasthan
Vadodara, Baroda | Gujarat
Visakhapatnam, Vizag, Vishakhapatnam | Andhra Pradesh
Coimbatore, Kovai | Tamil Nadu
Kanpur, Cawnpore | Uttar Pradesh
Nashik, Nasik | Maharashtra
Thiruvananthapuram, Trivandrum | Kerala
Bhubaneswar, Bhubaneshwar | Odisha
Noida | Uttar Pradesh
Gurugram, Gurgaon | Haryana
Dehradun | Uttarakhand
Ranchi | Jharkhand
Raipur | Chhattisgarh
Manali | Himachal Pradesh
Darjeeling | West Bengal
Puducherry, Pondicherry, Pondy | Puducherry
Ooty, Udhagamandalam, Ootacamund | Tamil Nadu
Leh | Ladakh
Gangtok | Sikkim
Shillong | Meghalaya
Rishikesh | Uttarakhand
Haridwar, Hardwar | Uttarakhand
Puri | Odisha
Jaisalmer | Rajasthan
Madurai | Tamil Nadu
Mangaluru, Mangalore | Karnataka
Prayagraj, Allahabad | Uttar Pradesh
Kozhikode, Calicut | Kerala
Vijayawada, Bezawada | Andhra Pradesh
Rajkot | Gujarat
Meerut | Uttar Pradesh
Ludhiana | Punjab
Jamshedpur, Tatanagar | Jharkhand
Gwalior | Madhya Pradesh
Jabalpur, Jubbulpore | Madhya Pradesh
Kota | Rajasthan
Nainital | Uttarakhand
Mussoorie | Uttarakhand
Panaji, Panjim | Goa
Margao, Madgaon | Goa
Mathura | Uttar Pradesh
Vrindavan, Brindavan | Uttar Pradesh
Ayodhya | Uttar Pradesh
Ajmer | Rajasthan
Pushkar | Rajasthan
Bikaner | Rajasthan
Siliguri | West Bengal
Jammu | Jammu and Kashmir
Imphal | Manipur
Kohima | Nagaland
Aizawl | Mizoram
Agartala | Tripura
Itanagar | Arunachal Pradesh
Port Blair, Sri Vijaya Puram | Andaman and Nicobar Islands
Tirupati | Andhra Pradesh
Warangal | Telangana
Salem | Tamil Nadu
Thane, Thana | Maharashtra
Navi Mumbai | Maharashtra
Ghaziabad | Uttar Pradesh
Faridabad | Haryana
Jalandhar, Jullundur | Punjab
Dharamshala, Dharamsala | Himachal Pradesh
Kanyakumari, Cape Comorin, Kanniyakumari | Tamil Nadu
Rameswaram, Rameshwaram | Tamil Nadu
Kodaikanal | Tamil Nadu
Munnar | Kerala
Alappuzha, Alleppey | Kerala
Lonavala, Lonavla | Maharashtra
Mahabaleshwar | Maharashtra
Shirdi | Maharashtra
Khajuraho | Madhya Pradesh
Ujjain | Madhya Pradesh
Bodh Gaya | Bihar
Gaya | Bihar
Howrah, Haora | West Bengal
Dhanbad | Jharkhand
Aurangabad, Chhatrapati Sambhajinagar, Sambhajinagar | Maharashtra
Solapur, Sholapur | Maharashtra
Kolhapur | Maharashtra
Hubballi, Hubli | Karnataka
Dharwad | Karnataka
Belagavi, Belgaum | Karnataka
Tiruchirappalli, Trichy, Tiruchi, Trichinopoly | Tamil Nadu
Thanjavur, Tanjore | Tamil Nadu
Kanchipuram, Kancheepuram | Tamil Nadu
Mahabalipuram, Mamallapuram | Tamil Nadu
Vellore | Tamil Nadu
Tirunelveli, Nellai | Tamil Nadu
Thoothukudi, Tuticorin | Tamil Nadu
Aligarh | Uttar Pradesh
Bareilly | Uttar Pradesh
Moradabad | Uttar Pradesh
Gorakhpur | Uttar Pradesh
Jhansi | Uttar Pradesh
Saharanpur | Uttar Pradesh
Mohali | Punjab
Patiala | Punjab
Bathinda, Bhatinda | Punjab
Pathankot | Punjab
Panipat | Haryana
Ambala | Haryana
Karnal | Haryana
Rohtak | Haryana
Kurukshetra | Haryana
Hampi | Karnataka
Udupi | Karnataka
Bhilai | Chhattisgarh
Bilaspur | Chhattisgarh and Himachal Pradesh
Cuttack | Odisha
Rourkela | Odisha
Durgapur | West Bengal
Asansol | West Bengal
Kharagpur | West Bengal
Digha | West Bengal
Kalimpong | West Bengal
Dibrugarh | Assam
Silchar | Assam
Jorhat | Assam
Tezpur | Assam
Tawang | Arunachal Pradesh
Bokaro | Jharkhand
Hazaribagh | Jharkhand
Muzaffarpur | Bihar
Bhagalpur | Bihar
Darbhanga | Bihar
Nellore | Andhra Pradesh
Guntur | Andhra Pradesh
Kurnool | Andhra Pradesh
Amaravati | Andhra Pradesh
Thrissur, Trichur | Kerala
Kollam, Quilon | Kerala
Kannur, Cannanore | Kerala
Kottayam | Kerala
Palakkad, Palghat | Kerala
Ernakulam | Kerala
Jamnagar | Gujarat
Bhavnagar | Gujarat
Gandhinagar | Gujarat
Dwarka | Gujarat
Somnath | Gujarat
Bhuj | Gujarat
Porbandar | Gujarat
Mount Abu, Abu | Rajasthan
Chittorgarh, Chittor | Rajasthan
Alwar | Rajasthan
Bharatpur | Rajasthan
Bundi | Rajasthan
Satara | Maharashtra
Sangli | Maharashtra
Latur | Maharashtra
Nanded | Maharashtra
Amravati | Maharashtra
Kalyan | Maharashtra
Panvel | Maharashtra
Alibag, Alibaug | Maharashtra
Matheran | Maharashtra
Ratnagiri | Maharashtra
Kullu | Himachal Pradesh
Mandi | Himachal Pradesh
Kasauli | Himachal Pradesh
Kasol | Himachal Pradesh
Dalhousie | Himachal Pradesh
Solan | Himachal Pradesh
Chamba | Himachal Pradesh
Palampur | Himachal Pradesh
McLeod Ganj | Himachal Pradesh
Gulmarg | Jammu and Kashmir
Pahalgam | Jammu and Kashmir
Sonamarg | Jammu and Kashmir
Kargil | Ladakh
Dras, Drass | Ladakh
Almora | Uttarakhand
Roorkee | Uttarakhand
Haldwani | Uttarakhand
Ranikhet | Uttarakhand
Lansdowne | Uttarakhand
Auli | Uttarakhand
Kedarnath | Uttarakhand
Badrinath | Uttarakhand
Joshimath | Uttarakhand
Cherrapunji, Sohra, Cherrapunjee | Meghalaya
Dimapur | Nagaland
Orchha | Madhya Pradesh
Sanchi | Madhya Pradesh
Mandu | Madhya Pradesh
Pachmarhi | Madhya Pradesh
Konark | Odisha
Auroville | Tamil Nadu
Santiniketan, Shantiniketan | West Bengal
Daman | Daman and Diu
Diu | Daman and Diu
Silvassa | Dadra and Nagar Haveli
Secunderabad | Telangana
Shivamogga, Shimoga | Karnataka
Davanagere, Davangere | Karnataka
Ballari, Bellary | Karnataka
Vijayapura, Bijapur | Karnataka
Kalaburagi, Gulbarga | Karnataka
Tumakuru, Tumkur | Karnataka
Raichur | Karnataka
Bidar | Karnataka
Hosapete, Hospet | Karnataka
Manipal | Karnataka
Hassan | Karnataka
Mandya | Karnataka
Chikkamagaluru, Chikmagalur | Karnataka
Madikeri, Mercara | Karnataka
Kolar | Karnataka
Gadag | Karnataka
Bagalkot, Bagalkote | Karnataka
Badami | Karnataka
Karwar | Karnataka
Gokarna | Karnataka
Chitradurga | Karnataka
Haveri | Karnataka
Koppal | Karnataka
Sringeri | Karnataka
Bhadravathi, Bhadravati | Karnataka
Sirsi | Karnataka
Dandeli | Karnataka
Murudeshwar | Karnataka
Channapatna | Karnataka
Ramanagara | Karnataka
Belur | Karnataka
Halebidu | Karnataka
Shravanabelagola | Karnataka
Kakinada | Andhra Pradesh
Rajahmundry, Rajamahendravaram | Andhra Pradesh
Kadapa, Cuddapah | Andhra Pradesh
Anantapur | Andhra Pradesh
Vizianagaram | Andhra Pradesh
Eluru | Andhra Pradesh
Ongole | Andhra Pradesh
Nandyal | Andhra Pradesh
Machilipatnam, Masulipatnam | Andhra Pradesh
Adoni | Andhra Pradesh
Tenali | Andhra Pradesh
Proddatur | Andhra Pradesh
Chittoor | Andhra Pradesh
Hindupur | Andhra Pradesh
Srikakulam | Andhra Pradesh
Bhimavaram | Andhra Pradesh
Madanapalle | Andhra Pradesh
Guntakal | Andhra Pradesh
Dharmavaram | Andhra Pradesh
Gudivada | Andhra Pradesh
Narasaraopet | Andhra Pradesh
Tadipatri | Andhra Pradesh
Kavali | Andhra Pradesh
Tadepalligudem | Andhra Pradesh
Puttaparthi | Andhra Pradesh
Srisailam | Andhra Pradesh
Srikalahasti | Andhra Pradesh
Chirala | Andhra Pradesh
Araku | Andhra Pradesh
Nizamabad | Telangana
Karimnagar | Telangana
Ramagundam | Telangana
Khammam | Telangana
Mahbubnagar | Telangana
Nalgonda | Telangana
Adilabad | Telangana
Suryapet | Telangana
Miryalaguda | Telangana
Siddipet | Telangana
Bhadrachalam | Telangana
Mancherial | Telangana
Medak | Telangana
Erode | Tamil Nadu
Tiruppur, Tirupur | Tamil Nadu
Dindigul | Tamil Nadu
Nagercoil | Tamil Nadu
Karaikudi | Tamil Nadu
Cuddalore | Tamil Nadu
Kumbakonam | Tamil Nadu
Chidambaram | Tamil Nadu
Hosur | Tamil Nadu
Karur | Tamil Nadu
Namakkal | Tamil Nadu
Sivakasi | Tamil Nadu
Pollachi | Tamil Nadu
Coonoor | Tamil Nadu
Yercaud | Tamil Nadu
Tiruvannamalai | Tamil Nadu
Velankanni | Tamil Nadu
Palani | Tamil Nadu
Ambattur | Tamil Nadu
Avadi | Tamil Nadu
Tambaram | Tamil Nadu
Rajapalayam | Tamil Nadu
Theni | Tamil Nadu
Nagapattinam | Tamil Nadu
Pudukkottai | Tamil Nadu
Ramanathapuram | Tamil Nadu
Malappuram | Kerala
Kasaragod, Kasargod | Kerala
Varkala | Kerala
Guruvayur, Guruvayoor | Kerala
Thalassery, Tellicherry | Kerala
Pathanamthitta | Kerala
Kovalam | Kerala
Thekkady | Kerala
Kumarakom | Kerala
Aluva, Alwaye | Kerala
Kalpetta | Kerala
Akola | Maharashtra
Dhule | Maharashtra
Ahmednagar, Ahilyanagar | Maharashtra
Chandrapur | Maharashtra
Parbhani | Maharashtra
Jalgaon | Maharashtra
Jalna | Maharashtra
Ichalkaranji | Maharashtra
Bhiwandi | Maharashtra
Malegaon | Maharashtra
Miraj | Maharashtra
Beed | Maharashtra
Yavatmal | Maharashtra
Wardha | Maharashtra
Gondia | Maharashtra
Nandurbar | Maharashtra
Barshi | Maharashtra
Osmanabad, Dharashiv | Maharashtra
Achalpur | Maharashtra
Udgir | Maharashtra
Hinganghat | Maharashtra
Dombivli, Dombivali | Maharashtra
Ulhasnagar | Maharashtra
Ambernath, Ambarnath | Maharashtra
Badlapur | Maharashtra
Vasai | Maharashtra
Virar | Maharashtra
Mira Bhayandar, Bhayandar | Maharashtra
Pimpri Chinchwad, Pimpri, Chinchwad | Maharashtra
Karad | Maharashtra
Khandala | Maharashtra
Panchgani | Maharashtra
Igatpuri | Maharashtra
Pandharpur | Maharashtra
Baramati | Maharashtra
Bhusawal | Maharashtra
Hingoli | Maharashtra
Buldhana | Maharashtra
Washim | Maharashtra
Gadchiroli | Maharashtra
Chiplun | Maharashtra
Malvan | Maharashtra
Sawantwadi | Maharashtra
Palghar | Maharashtra
Junagadh | Gujarat
Gandhidham | Gujarat
Anand | Gujarat
Nadiad | Gujarat
Morbi, Morvi | Gujarat
Mehsana, Mahesana | Gujarat
Bharuch, Broach | Gujarat
Vapi | Gujarat
Navsari | Gujarat
Valsad, Bulsar | Gujarat
Veraval | Gujarat
Surendranagar | Gujarat
Godhra | Gujarat
Dahod | Gujarat
Palanpur | Gujarat
Patan | Gujarat
Ankleshwar | Gujarat
Mundra | Gujarat
Palitana | Gujarat
Botad | Gujarat
Amreli | Gujarat
Himatnagar | Gujarat
Khambhat, Cambay | Gujarat
Saputara | Gujarat
Bhilwara | Rajasthan
Sikar | Rajasthan
Pali | Rajasthan
Sri Ganganagar, Ganganagar | Rajasthan
Tonk | Rajasthan
Kishangarh | Rajasthan
Barmer | Rajasthan
Nagaur | Rajasthan
Jhunjhunu | Rajasthan
Churu | Rajasthan
Hanumangarh | Rajasthan
Dausa | Rajasthan
Dholpur | Rajasthan
Karauli | Rajasthan
Sawai Madhopur | Rajasthan
Baran | Rajasthan
Jhalawar | Rajasthan
Banswara | Rajasthan
Dungarpur | Rajasthan
Jalore, Jalor | Rajasthan
Sirohi | Rajasthan
Beawar | Rajasthan
Mandawa | Rajasthan
Nathdwara | Rajasthan
Pokhran, Pokaran | Rajasthan
Neemrana | Rajasthan
Firozabad | Uttar Pradesh
Muzaffarnagar | Uttar Pradesh
Shahjahanpur | Uttar Pradesh
Rampur | Uttar Pradesh
Farrukhabad | Uttar Pradesh
Hapur | Uttar Pradesh
Etawah | Uttar Pradesh
Mirzapur | Uttar Pradesh
Bulandshahr | Uttar Pradesh
Sambhal | Uttar Pradesh
Amroha | Uttar Pradesh
Fatehpur | Uttar Pradesh
Raebareli, Rai Bareli | Uttar Pradesh
Amethi | Uttar Pradesh
Orai | Uttar Pradesh
Bahraich | Uttar Pradesh
Unnao | Uttar Pradesh
Jaunpur | Uttar Pradesh
Sitapur | Uttar Pradesh
Faizabad | Uttar Pradesh
Budaun, Badaun | Uttar Pradesh
Greater Noida | Uttar Pradesh
Mau | Uttar Pradesh
Azamgarh | Uttar Pradesh
Ballia | Uttar Pradesh
Ghazipur | Uttar Pradesh
Basti | Uttar Pradesh
Gonda | Uttar Pradesh
Deoria | Uttar Pradesh
Lakhimpur | Uttar Pradesh
Hardoi | Uttar Pradesh
Barabanki | Uttar Pradesh
Sultanpur | Uttar Pradesh
Pratapgarh | Uttar Pradesh
Kannauj | Uttar Pradesh
Mainpuri | Uttar Pradesh
Etah | Uttar Pradesh
Hathras | Uttar Pradesh
Bijnor | Uttar Pradesh
Baghpat | Uttar Pradesh
Shamli | Uttar Pradesh
Pilibhit | Uttar Pradesh
Lalitpur | Uttar Pradesh
Banda | Uttar Pradesh
Chitrakoot | Uttar Pradesh
Sarnath | Uttar Pradesh
Kushinagar | Uttar Pradesh
Modinagar | Uttar Pradesh
Khurja | Uttar Pradesh
Bhadohi | Uttar Pradesh
Rudrapur | Uttarakhand
Pithoragarh | Uttarakhand
Kashipur | Uttarakhand
Kotdwar | Uttarakhand
Uttarkashi | Uttarakhand
Chamoli | Uttarakhand
Tehri, New Tehri | Uttarakhand
Bhimtal | Uttarakhand
Kausani | Uttarakhand
Mukteshwar | Uttarakhand
Rudraprayag | Uttarakhand
Devprayag | Uttarakhand
Chakrata | Uttarakhand
Gangotri | Uttarakhand
Una | Himachal Pradesh
Hamirpur | Himachal Pradesh
Kangra | Himachal Pradesh
Keylong | Himachal Pradesh
Kaza | Himachal Pradesh
Chail | Himachal Pradesh
Kufri | Himachal Pradesh
Nahan | Himachal Pradesh
Hoshiarpur | Punjab
Batala | Punjab
Moga | Punjab
Abohar | Punjab
Phagwara | Punjab
Firozpur, Ferozepur | Punjab
Kapurthala | Punjab
Khanna | Punjab
Sangrur | Punjab
Barnala | Punjab
Rupnagar, Ropar | Punjab
Gurdaspur | Punjab
Faridkot | Punjab
Muktsar | Punjab
Malerkotla | Punjab
Anandpur Sahib | Punjab
Zirakpur | Punjab
Fazilka | Punjab
Hisar, Hissar | Haryana
Sonipat, Sonepat | Haryana
Panchkula | Haryana
Yamunanagar | Haryana
Bhiwani | Haryana
Bahadurgarh | Haryana
Sirsa | Haryana
Jind | Haryana
Thanesar | Haryana
Kaithal | Haryana
Rewari | Haryana
Palwal | Haryana
Narnaul | Haryana
Fatehabad | Haryana
Hansi | Haryana
Jhajjar | Haryana
Manesar | Haryana
Purnia, Purnea | Bihar
Bihar Sharif | Bihar
Arrah | Bihar
Begusarai | Bihar
Katihar | Bihar
Chhapra, Chapra | Bihar
Munger, Monghyr | Bihar
Saharsa | Bihar
Sasaram | Bihar
Hajipur | Bihar
Siwan | Bihar
Bettiah | Bihar
Motihari | Bihar
Kishanganj | Bihar
Jamalpur | Bihar
Buxar | Bihar
Jehanabad | Bihar
Nalanda | Bihar
Rajgir | Bihar
Vaishali | Bihar
Samastipur | Bihar
Madhubani | Bihar
Sitamarhi | Bihar
Gopalganj | Bihar
Nawada | Bihar
Dehri | Bihar
Danapur | Bihar
Araria | Bihar
Madhepura | Bihar
Supaul | Bihar
Jamui | Bihar
Raxaul | Bihar
Barauni | Bihar
Deoghar | Jharkhand
Giridih | Jharkhand
Ramgarh | Jharkhand
Dumka | Jharkhand
Chaibasa | Jharkhand
Daltonganj, Medininagar | Jharkhand
Netarhat | Jharkhand
Adityapur | Jharkhand
Mango | Jharkhand
Berhampur, Brahmapur | Odisha
Sambalpur | Odisha
Balasore, Baleshwar | Odisha
Jharsuguda | Odisha
Angul | Odisha
Bhadrak | Odisha
Baripada | Odisha
Paradip, Paradeep | Odisha
Koraput | Odisha
Jeypore | Odisha
Rayagada | Odisha
Dhenkanal | Odisha
Balangir, Bolangir | Odisha
Gopalpur | Odisha
Kendrapara | Odisha
Bhawanipatna | Odisha
Bardhaman, Burdwan | West Bengal
Malda, English Bazar | West Bengal
Haldia | West Bengal
Midnapore, Medinipur, Midnapur | West Bengal
Kurseong | West Bengal
Jalpaiguri | West Bengal
Cooch Behar | West Bengal
Alipurduar | West Bengal
Bishnupur | West Bengal and Manipur
Bankura | West Bengal
Purulia | West Bengal
Krishnanagar | West Bengal
Nabadwip | West Bengal
Mayapur | West Bengal
Bolpur | West Bengal
Murshidabad | West Bengal
Baharampur, Berhampore | West Bengal
Raiganj | West Bengal
Balurghat | West Bengal
Barasat | West Bengal
Barrackpore, Barrackpur | West Bengal
Serampore, Srirampur | West Bengal
Chandannagar, Chandernagore | West Bengal
Hooghly, Hugli | West Bengal
Kalyani | West Bengal
Dum Dum | West Bengal
Salt Lake, Bidhannagar | West Bengal
Rajarhat, New Town | West Bengal
Diamond Harbour | West Bengal
Bakkhali | West Bengal
Mandarmani | West Bengal
Naihati | West Bengal
Bhatpara | West Bengal
Baranagar | West Bengal
Habra | West Bengal
Bongaon, Bangaon | West Bengal
Basirhat | West Bengal
Tamluk | West Bengal
Contai, Kanthi | West Bengal
Ranaghat | West Bengal
Shantipur, Santipur | West Bengal
Suri | West Bengal
Rampurhat | West Bengal
Tarakeswar | West Bengal
Raniganj | West Bengal
Mirik | West Bengal
Uluberia | West Bengal
Uttarpara | West Bengal
Sonarpur | West Bengal
Madhyamgram | West Bengal
Tinsukia | Assam
Nagaon | Assam
Sivasagar, Sibsagar | Assam
Bongaigaon | Assam
Dhubri | Assam
Goalpara | Assam
Karimganj | Assam
Haflong | Assam
Diphu | Assam
Majuli | Assam
Barpeta | Assam
Nalbari | Assam
Golaghat | Assam
Dispur | Assam
Kokrajhar | Assam
Digboi | Assam
Tura | Meghalaya
Jowai | Meghalaya
Dawki | Meghalaya
Churachandpur | Manipur
Moreh | Manipur
Ukhrul | Manipur
Mokokchung | Nagaland
Mon | Nagaland
Tuensang | Nagaland
Wokha | Nagaland
Lunglei | Mizoram
Champhai | Mizoram
Dharmanagar | Tripura
Ziro | Arunachal Pradesh
Pasighat | Arunachal Pradesh
Bomdila | Arunachal Pradesh
Naharlagun | Arunachal Pradesh
Tezu | Arunachal Pradesh
Pelling | Sikkim
Namchi | Sikkim
Lachung | Sikkim
Lachen | Sikkim
Ravangla | Sikkim
Ratlam | Madhya Pradesh
Sagar, Saugor | Madhya Pradesh
Satna | Madhya Pradesh
Rewa | Madhya Pradesh
Dewas | Madhya Pradesh
Burhanpur | Madhya Pradesh
Khandwa | Madhya Pradesh
Singrauli | Madhya Pradesh
Morena | Madhya Pradesh
Bhind | Madhya Pradesh
Guna | Madhya Pradesh
Shivpuri | Madhya Pradesh
Vidisha | Madhya Pradesh
Chhindwara | Madhya Pradesh
Mandsaur | Madhya Pradesh
Neemuch | Madhya Pradesh
Katni | Madhya Pradesh
Damoh | Madhya Pradesh
Omkareshwar | Madhya Pradesh
Maheshwar | Madhya Pradesh
Itarsi | Madhya Pradesh
Hoshangabad, Narmadapuram | Madhya Pradesh
Betul | Madhya Pradesh
Seoni | Madhya Pradesh
Balaghat | Madhya Pradesh
Mandla | Madhya Pradesh
Shahdol | Madhya Pradesh
Chhatarpur | Madhya Pradesh
Panna | Madhya Pradesh
Tikamgarh | Madhya Pradesh
Datia | Madhya Pradesh
Sehore | Madhya Pradesh
Dhar | Madhya Pradesh
Jhabua | Madhya Pradesh
Mhow | Madhya Pradesh
Chanderi | Madhya Pradesh
Amarkantak | Madhya Pradesh
Durg | Chhattisgarh
Korba | Chhattisgarh
Raigarh | Chhattisgarh
Jagdalpur | Chhattisgarh
Rajnandgaon | Chhattisgarh
Ambikapur | Chhattisgarh
Dhamtari | Chhattisgarh
Kanker | Chhattisgarh
Dantewada | Chhattisgarh
Katra | Jammu and Kashmir
Udhampur | Jammu and Kashmir
Kathua | Jammu and Kashmir
Anantnag | Jammu and Kashmir
Baramulla | Jammu and Kashmir
Sopore | Jammu and Kashmir
Kupwara | Jammu and Kashmir
Pulwama | Jammu and Kashmir
Rajouri | Jammu and Kashmir
Poonch, Punch | Jammu and Kashmir
Vasco da Gama, Vasco | Goa
Mapusa | Goa
Ponda | Goa
Calangute | Goa
Candolim | Goa
Kavaratti | Lakshadweep
Karaikal | Puducherry
Mahe | Puducherry
Yanam | Puducherry
`;

const DISH = `
biryani, biriyani, briyani, chicken biryani, mutton biryani, veg biryani, egg biryani, hyderabadi biryani, kolkata biryani
samosa, shingara, singara
dosa, dosai, dose, thosai
butter chicken, murgh makhani
idli, idly
paneer butter masala, paneer makhani
pani puri, golgappa, puchka, phuchka, gupchup, pani poori, fuchka
vada pav, wada pav, vada pao
pav bhaji, pao bhaji
naan, nan
paneer
dal, daal, dhal, dal chawal, dal rice, dal bhat
chole bhature, chhole bhature, chole bhatura
rajma chawal, rajma, rajma rice
roti, chapati, chapathi, phulka, rotli, chapatti
rice, chawal, bhaat, bhat, steamed rice
paratha, parantha
masala dosa, mysore masala dosa
poha, pohe, avalakki, aval upma, kanda poha, kande pohe, chirer pulao, batata poha
upma, uppittu, upma rava
dhokla
sambar, sambhar, sambaar, huli
rasam, saaru, chaaru
momos, momo, chicken momos, veg momos
khichdi, khichuri, khichri
palak paneer, saag paneer
tandoori chicken
pakora, pakoda, bhajiya, bhaji, bhajji, pakodi, kanda bhaji, onion pakora, onion bhaji, piyaju, peyaji, pyaz pakoda
puri, poori, puri bhaji, poori bhaji, poori masala, puri sabzi, aloo puri
chaat, chat
kebab, kabab
korma, qorma, kurma
dal makhani
rogan josh, roghan josh
aloo gobi
aloo paratha
shahi paneer
kadai paneer, karahi paneer, kadhai paneer
matar paneer, mutter paneer, mattar paneer
malai kofta
vada, vadai, medu vada, wada
uttapam, uthappam, uttappa
bhel puri, bhel
kathi roll, kati roll, egg roll, chicken roll, frankie, paneer roll
paneer tikka
chicken tikka
chicken tikka masala
keema, kheema, qeema
haleem
nihari, nalli nihari
pulao, pulav, polao, veg pulao, matar pulao, peas pulao
jeera rice, zeera rice
curd rice, thayir sadam, dahi chawal, mosaranna, daddojanam
lemon rice, chitranna, nimmakaya pulihora
tamarind rice, puliyogare, pulihora, puliyodharai
bisi bele bath, bisi bele bhath | Karnataka
pongal, ven pongal, venn pongal, khara pongal | Tamil Nadu
appam, palappam | Kerala
puttu, puttu kadala | Kerala
idiyappam, nool puttu, string hoppers | Kerala and Tamil Nadu
avial, aviyal | Kerala
poriyal, thoran, palya
kadhi, karhi, kadhi pakora, kadhi chawal
raita
papad, papadum, appalam, pappadam, papadam, masala papad
pickle, achar, achaar, oorugai
chutney, chatni, chammanthi, thogayal
litti chokha, litti, litti choka, baati chokha | Bihar
dal baati churma, dal bati, dal baati, dal bati churma | Rajasthan
gatte ki sabzi, gatta curry, gatte | Rajasthan
laal maas, lal maas | Rajasthan
ker sangri | Rajasthan
undhiyu | Gujarat
thepla | Gujarat
khandvi, suralichi vadi | Gujarat
khakhra | Gujarat
fafda | Gujarat
handvo | Gujarat
dabeli | Kutch, Gujarat
khaman | Gujarat
misal pav, misal | Maharashtra
usal | Maharashtra
sabudana khichdi
sabudana vada | Maharashtra
thalipeeth | Maharashtra
zunka bhakar, zunka, jhunka, jhunka bhakar | Maharashtra
pithla | Maharashtra
bharli vangi | Maharashtra
vindaloo | Goa
xacuti, chicken xacuti | Goa
cafreal, chicken cafreal | Goa
sorpotel | Goa
balchao, prawn balchao | Goa
ros omelette | Goa
bhindi masala, bhindi fry, bhindi
baingan bharta, baigan bharta, begun pora, vangyache bharit, ringan no olo
begun bhaja, baingan bhaja, begun bhaji | West Bengal
sorshe ilish, shorshe ilish | West Bengal
bhapa ilish, ilish bhapa | West Bengal
chingri malai curry, chingri malaikari, prawn malai curry | West Bengal
kosha mangsho, kasha mangsho | West Bengal
luchi | West Bengal
cholar dal | West Bengal
aloo posto, alu posto | West Bengal
shukto | West Bengal
mochar ghonto | West Bengal
radhaballabhi | West Bengal
kachori, kochuri, kachauri
ghugni | West Bengal
jhalmuri | West Bengal
mughlai paratha, moglai porota | Kolkata
aloo dum, dum aloo, alur dom, dum olav
kabiraji, fish kabiraji, kobiraji | Kolkata
cutlet
machher jhol, macher jhol, fish curry, meen curry, meen kuzhambu, chepala pulusu, machli curry, goan fish curry
fish fry
pakhala, panta bhat, poita bhat, pazhaya sadam, pazhankanji, pakhala bhata, bore baasi
dalma | Odisha
santula | Odisha
masor tenga, machor tenga | Assam
khar | Assam
aloo pitika | Assam
thukpa
thenthuk | Ladakh and Sikkim
tingmo
shabaley, shapaley, sha phaley | Sikkim
phagshapa | Sikkim
gundruk | Sikkim
jadoh | Meghalaya
dohneiiong | Meghalaya
eromba, iromba | Manipur
singju | Manipur
axone, akhuni | Nagaland
galho | Nagaland
smoked pork | Nagaland
bai | Mizoram
skyu | Ladakh
siddu | Himachal Pradesh
chana madra, madra | Himachal Pradesh
chha gosht | Himachal Pradesh
kafuli | Uttarakhand
aloo ke gutke | Uttarakhand
chainsoo | Uttarakhand
phaanu | Uttarakhand
makki ki roti, makke di roti, makke ki roti | Punjab
sarson ka saag, sarson da saag | Punjab
amritsari kulcha, kulcha, chole kulche, matar kulcha | Punjab
amritsari fish, amritsari machhi | Punjab
tehri, tahri, tehari | Uttar Pradesh
galouti kebab, galawati kebab, galauti kebab | Lucknow
tunday kebab, tunde ke kabab, tunday kabab | Lucknow
kakori kebab | Uttar Pradesh
shami kebab, shami kabab
seekh kebab, seekh kabab
boti kebab, boti kabab
reshmi kebab, reshmi kabab
hara bhara kebab, hara bhara kabab
pathar ka gosht | Hyderabad
bhuna gosht
mutton curry, goat curry, mutton masala, mangsher jhol
chicken curry, chicken masala, murgh curry, murgir jhol
egg curry, anda curry, dimer jhol, dim kosha, mutta curry
chicken 65, chicken sixty five
gobi manchurian, manchurian, gobi manchuri, chicken manchurian, veg manchurian
chilli chicken, chilly chicken
chilli paneer, paneer chilli
hakka noodles, chow mein, chowmin, noodles, chilli garlic noodles
fried rice
schezwan rice
chicken lollipop
maggi
sandwich, veg sandwich, bombay sandwich, masala toast
spring roll
bread roll
puff, egg puff, veg puff, curry puff, patties
bread pakora
omelette, bread omelette, omelet, bread omelet
Chettinad chicken, chicken chettinad | Tamil Nadu
parotta, porotta, barotta, kerala parotta, malabar parotta | Kerala and Tamil Nadu
kothu parotta | Tamil Nadu
beef fry | Kerala
karimeen pollichathu, meen pollichathu | Kerala
meen moilee, fish moilee, fish molee | Kerala
kappa | Kerala
theeyal, ulli theeyal | Kerala
olan | Kerala
erissery | Kerala
kaalan, kalan | Kerala
pulissery, moru curry, mor kuzhambu
kadala curry | Kerala
sadya, onam sadya | Kerala
chicken stew, ishtu, ishtoo, kerala stew, stew | Kerala
duck roast, tharavu roast | Kerala
pachadi
kootu | Tamil Nadu
kuzhambu, vatha kuzhambu, kulambu | Tamil Nadu
adai | Tamil Nadu
sundal | Tamil Nadu
pesarattu | Andhra Pradesh
gongura pachadi, gongura, gongura mutton | Andhra Pradesh
gutti vankaya, ennegayi, gutti vankaya kura
punugulu | Andhra Pradesh
mirchi bajji, mirapakaya bajji, mirchi bhajiya, mirchi vada
mirchi ka salan | Hyderabad
bagara baingan | Hyderabad
marag | Hyderabad
sarva pindi | Telangana
bhakri, jolada rotti, jowar roti, jonna rotte, jolada roti
bajre ki roti, bajra roti, sajja rotte
ragi mudde, ragi ball, ragi sangati, sangati, mudde | Karnataka
akki roti, akki rotti | Karnataka
neer dosa | Mangaluru, Karnataka
rava dosa
set dosa
benne dosa, davangere benne dosa | Davanagere, Karnataka
ragi dosa
paper dosa
onion dosa
rava idli | Karnataka
thatte idli | Karnataka
kori rotti | Mangaluru, Karnataka
goli baje, mangalore bajji, mangalore bonda | Mangaluru, Karnataka
bonda, mysore bonda
batata vada, aloo bonda
maddur vada | Maddur, Karnataka
masala vada, paruppu vadai, dal vada
dahi vada, dahi bhalla, doi bora, thayir vadai, perugu vada, mosaru vade, dahi bhalle
vangi bath, vangi bhath, vangi bhat | Karnataka
khara bath | Karnataka
saagu | Karnataka
kosambari, koshimbir
gojju | Karnataka
paddu, appe, gunta ponganalu, kuzhi paniyaram, ponganalu
pathrode, patra, alu vadi, patrode
coorg pandi curry, pandi curry | Coorg, Karnataka
kadambuttu | Coorg, Karnataka
tomato rice, tomato bath, thakkali sadam
coconut rice, thengai sadam
ghee rice, neychoru
sambar rice, sambar sadam
dahi puri
sev puri
ragda pattice, ragda patties
aloo tikki
aloo chaat
papdi chaat
raj kachori
samosa chaat
keema pav, kheema pav | Mumbai
bun maska | Mumbai
akuri | Parsi kitchens
berry pulao, berry pulav | Parsi kitchens
dhansak | Parsi kitchens
patra ni machhi | Parsi kitchens
sali boti, salli boti | Parsi kitchens
bombil fry, bombay duck | Mumbai
kombdi vade | Maharashtra
sol kadhi | the Konkan
veg kolhapuri
tambda rassa | Kolhapur, Maharashtra
pandhra rassa | Kolhapur, Maharashtra
kothimbir vadi | Maharashtra
masale bhat | Maharashtra
varan bhaat, varan bhat | Maharashtra
prawn curry, jhinga curry, chemmeen curry, prawns curry
prawn koliwada, koliwada prawns | Mumbai
crab curry
pomfret fry
surmai fry
paneer bhurji
egg bhurji, anda bhurji
paneer do pyaza
chicken do pyaza
methi malai matar
gobi paratha
methi paratha
paneer paratha
lachha paratha
sattu paratha | Bihar
missi roti
rumali roti, roomali roti
tandoori roti
butter naan
garlic naan
sheermal
bakarkhani, baqarkhani
chana masala, chole, chhole, chana
aloo matar, aloo mutter
aloo methi
jeera aloo, aloo jeera, zeera aloo
navratan korma
lauki kofta
kofta curry, kofta
dal tadka, tadka dal, dal fry, tarka dal
panchmel dal, panchratna dal | Rajasthan
besan chilla, chilla, cheela, pudla, moong dal chilla, chila
sev tamatar, sev tameta nu shaak | Gujarat
sev usal | Gujarat
locho, surti locho | Surat, Gujarat
muthia, muthiya | Gujarat
dal dhokli
bhutte ka kees | Indore, Madhya Pradesh
dal bafla, bafla | Madhya Pradesh
fara, faraa | Chhattisgarh and Uttar Pradesh
dahi chura, chura dahi, doi chire | Bihar
champaran meat, ahuna mutton, champaran mutton | Champaran, Bihar
dhuska | Jharkhand
gushtaba, goshtaba | Kashmir
rista | Kashmir
yakhni | Kashmir
tabak maaz | Kashmir
haak | Kashmir
kashmiri pulao, modur pulao | Kashmir
murukku, chakli, chakri, chakkuli, jantikalu
sev
mathri
bhujia, aloo bhujia
chivda, chiwda
namkeen
thali
kanji, ganji, congee
aloo sabzi, aloo ki sabzi, aloo bhaji
mixed vegetable, mix veg, veg curry
chicken fry, fried chicken
soya chaap, malai chaap | Delhi
rezala, chicken rezala | Kolkata
chaap, chicken chaap | Kolkata
egg devil, dimer devil | Kolkata
aloo chop, alur chop, vegetable chop | West Bengal
beguni | West Bengal
telebhaja | West Bengal
doi maach, doi mach | West Bengal
basanti pulao, mishti pulao | West Bengal
paturi, bhetki paturi, ilish paturi | West Bengal
dhokar dalna | West Bengal
echorer dalna, echor | West Bengal
muri ghonto | West Bengal
labra | West Bengal
lau chingri | West Bengal
churumuri, girmit | Karnataka
mangalore buns, buns | Mangaluru, Karnataka
chicken sukka, kori sukka, mutton sukka | Mangaluru, Karnataka
ghee roast, chicken ghee roast, ghee roast dosa | Karnataka
bassaru | Karnataka
khotto, khotte, kotte kadubu | Karnataka
pepper chicken, chicken pepper fry
podi idli
idli podi, gunpowder, milagai podi, karam podi, podi
vada curry | Chennai
kari dosa | Madurai, Tamil Nadu
kola urundai | Chettinad, Tamil Nadu
mutton chukka, chukka | Tamil Nadu
kuska | Tamil Nadu
salna | Tamil Nadu
vazhaipoo vadai | Tamil Nadu
pazham pori, banana fritters, ethakka appam | Kerala
pathiri, chatti pathiri | Kerala
inji curry, puli inji | Kerala
kallumakkaya | Kerala
avakaya, avakai | Andhra Pradesh
ulavacharu | Andhra Pradesh
pappu, tomato pappu, pappu charu | Andhra Pradesh and Telangana
natu kodi pulusu | Andhra Pradesh
chicken majestic | Hyderabad
dalcha | Hyderabad
lukhmi | Hyderabad
khatti dal | Hyderabad
paya, paaya, aattukaal paya
bheja fry
kaleji, liver fry
murgh musallam
raan
aloo gosht
railway mutton curry
dak bungalow chicken
yakhni pulao
safed maas | Rajasthan
pyaaz kachori, pyaaz ki kachori | Jodhpur, Rajasthan
papad ki sabzi | Rajasthan
raab | Rajasthan
bedmi puri, bedmi poori, bedai | Uttar Pradesh
tamatar chaat | Varanasi, Uttar Pradesh
chura matar | Varanasi, Uttar Pradesh
tokri chaat, basket chaat | Lucknow
nimona | Uttar Pradesh
dal pitha, pittha | Bihar
rugra | Jharkhand
chilka roti | Jharkhand
angakar roti | Chhattisgarh
garadu | Indore, Madhya Pradesh
dal paniya, paniya | Madhya Pradesh
khichu | Gujarat
gathiya, ganthiya | Gujarat
methi gota, gota, methi na gota | Gujarat
chorafali | Gujarat
aamti, amti | Maharashtra
chicken kolhapuri, kolhapuri chicken | Kolhapur, Maharashtra
choris pav, chorizo pav, goan sausage | Goa
sannas, sanna | Goa
poi, poee | Goa
caldine, caldinho | Goa
dahibara aloodum, dahi bara aludum | Cuttack, Odisha
dahi baigana | Odisha
besara, machha besara | Odisha
bamboo shoot pork, pork with bamboo shoot | Nagaland
vawksa rep | Mizoram
mui borok | Tripura
chakhwi | Tripura
kangshoi, chamthong | Manipur
doh khleh | Meghalaya
tungrymbai | Meghalaya
pumaloi | Meghalaya
kinema | Sikkim
babru | Himachal Pradesh
tudkiya bhath | Chamba, Himachal Pradesh
kullu trout | Himachal Pradesh
gahat ki dal | Uttarakhand
kandali ka saag | Uttarakhand
nadru monje | Kashmir
fruit chaat
chana jor garam
shorba, tomato shorba
manchow soup
chop suey, american chopsuey
`;

const ANIMAL = `
dog, kutta, puppy, pup, kukur
cat, billi, kitten, biral, beral
lion, sher, babbar sher, singh, singho, shingho
tiger, bagh, baagh, bengal tiger, royal bengal tiger
elephant, haathi, hathi, gaj, hati
cow, gaay, gai, calf, bachhda, goru, bachhur
monkey, bandar, banor, bandor
horse, ghoda, ghora, stallion, mare
rabbit, khargosh, khorgosh
goat, bakri, bakra, chhagol, chagol
buffalo, bhains, water buffalo, mohish, mosh
camel, oont, unt, ut
donkey, gadha
snake, saanp, sanp, shap, saap
bear, bhalu, black bear, brown bear, grizzly bear, grizzly, bhalluk, bhaluk
deer, hiran, horin
mouse, chuha, idur, indur
fox, lomdi, fennec fox, arctic fox, red fox, khek shiyal
wolf, bhediya, nekre, nekre bagh
peacock, mor, peafowl, peahen, moyur
parrot, tota, tiya, tiya pakhi
crow, kauwa, kauva, kak, kaak
pig, suar, shuor, shukor
sheep, bhed, lamb, memna, bhera
giraffe, jiraf
zebra
cheetah
leopard, tendua, chitabagh
panther
crocodile, magarmachh, magarmach, kumir
alligator
frog, mendak, byang, bang
toad, kuno byang
tortoise, kachhua, kachua, kochchhop, kochhop, kochchop
turtle, sea turtle, kachhim
squirrel, gilhari, kathbirali, kathberali
lizard, chhipkali, chipkali, tiktiki
rhinoceros, gainda, rhino, gondar
hippopotamus, hippo, dariyai ghoda, jolohosti, jolhosti
kangaroo
panda
koala
gorilla
chimpanzee, chimp
orangutan
langur, hanuman
lemur
baboon
gibbon, hoolock gibbon, ulluk
macaque, rhesus macaque, lion tailed macaque, bonnet macaque
sloth, sloth bear
ox, bail, bull, bullock, bolod, shar
nilgai, blue bull
blackbuck, krishna mrig
chital, spotted deer, chitra horin
sambar
barasingha, swamp deer
sangai
antelope
gazelle, chinkara
chowsingha
impala
gaur, indian bison
bison
yak
mithun, gayal
markhor
ibex
bharal, blue sheep
urial
hangul, kashmir stag
musk deer, kasturi mrig, kosturi mrigo
muntjac, barking deer, maya horin
mouse deer
moose
elk
reindeer
llama
alpaca
hyena, lakadbaggha, hayna, haina
jackal, siyar, geedar, shiyal, sheyal
dhole
coyote
jaguar
puma, cougar
lynx
caracal
ocelot
snow leopard, him tendua
clouded leopard
fishing cat, baghrol, mechho bagh, mecho biral
jungle cat, bon biral
civet, gondhogokul, khotash, bham
mongoose, nevla, beji
meerkat
otter, udbilav, bhodor, udbiral
badger
honey badger, ratel
weasel
skunk
raccoon
red panda, lal panda
binturong
polar bear
seal
walrus
sea lion
dolphin, gangetic dolphin, susu, shushuk
whale, humpback whale, timi
blue whale
porpoise
dugong, sea cow
manatee
shark, hammerhead shark, great white shark, tiger shark, hangor
hedgehog
porcupine, sahi, shojaru
pangolin, bonrui
anteater
armadillo
aardvark
platypus
echidna
opossum
wombat
wallaby
tasmanian devil
mole
shrew, chhucho
rat
hamster
guinea pig
gerbil
beaver
chinchilla
capybara
hare
bat, chamgadar, badur, chamchike
flying fox
flying squirrel
wild boar, jungli suar, boar, bon shuor
warthog
okapi
tapir
wildebeest
mule, khachchar, khochchor
pony
wild ass, khur
python, ajgar, ajogor
cobra, nag, naag, king cobra, gokhro, keute, shonkhochur
viper, chondrobora
krait, karait, kalach
rat snake, dhaman, darash
anaconda
rattlesnake
boa
chameleon, girgit, girgiti
gecko, tokay gecko
iguana
monitor lizard, goh, goshap
komodo dragon
gharial, mecho kumir
salamander
newt
fish, machli, machhli, machhi, machh, mach
rohu, rui
hilsa, ilish
catla, katla
goldfish
tuna
salmon
catfish, magur, shingi
eel, baan machh
seahorse
starfish, tara machh
stingray, manta ray, shonkor machh
swordfish
piranha
clownfish
octopus
squid
jellyfish
crab, kekda, kankra, kakra
lobster
prawn, jhinga, shrimp, chingri, golda chingri, bagda chingri
oyster, jhinuk
snail, ghongha, shamuk, gugli
slug
leech, jonk, jok
earthworm, kenchua, worm, kencho
ant, cheenti, chinti, pipre, pinpre
bee, madhumakkhi, honeybee, moumachhi, moumachi
fly, makkhi, housefly, machi
mosquito, machhar, machchhar, mosha
cockroach, tilchatta, arshola, telapoka
butterfly, titli, projapoti
moth
spider, makdi, makorsha
scorpion, bichhu, bichchhu, bichhe, kankra bichhe
beetle, gubre poka
ladybird, ladybug
grasshopper, tidda, ghash foring
locust, tiddi, pongopal
cricket, jhingur, jhijhi poka
dragonfly, foring, phoring
firefly, jugnu, glowworm, jonaki
wasp, bolta
hornet, bhimrul
termite, deemak, ui poka
bedbug, khatmal, chharpoka
louse, lice, joon, ukun
flea
tick
centipede, kankhajura, tentul bichhe
millipede, kenno
praying mantis, mantis
caterpillar, shuopoka
sparrow, gauraiya, chidiya, chorui, charui
pigeon, kabutar, payra
owl, ullu, barn owl, pecha, pencha
eagle, garud, igol
kite, cheel, chil
hawk
falcon, baaz, baaj
vulture, giddh, shokun
cuckoo, koel, koyal, kokil
myna, maina, mynah, moyna, shalik
bulbul, bulbuli
hen, murgi, chicken
rooster, murga, morog
duck, batakh, hash, patihash
goose, rajhash
swan, hans, rajhansh
crane, saras, sarus crane, sharosh
stork, shamukkhol
heron
egret, bagula, bok
flamingo
pelican
penguin
ostrich, shuturmurg, utpakhi
emu
turkey
quail, bater
partridge, teetar, titar, titir
kingfisher, kilkila, machhranga, machranga
woodpecker, kathphodwa, kaththokra
hoopoe, hudhud, mohonchura
hornbill, dhanesh, dhonesh
sunbird, moutushi
hummingbird
robin
magpie
nightingale
swallow, ababil
seagull, gull, gangchil
albatross
puffin
toucan
macaw
cockatoo
lapwing, titahri, hottiti
drongo, finge, phinge
great indian bustard, godawan, bustard
jungle fowl, bon morog
raven, darkak
bird, pakhi, panchhi
insect, poka
ape, bonmanush
killer whale, orca
narwhal
beluga, beluga whale
mink
ferret
stoat
wolverine
dingo
quokka
bandicoot
marmot
pika
vole
lemming
loris, slender loris, slow loris, lojjaboti banor
tarsier
marmoset
nilgiri tahr, tahr, himalayan tahr
takin
goral
serow
hog deer, para horin
zebu
sardine
mackerel, bangda
cod
trout
carp
pomfret
surmai, kingfish
pufferfish
betta fish, guppy
clam
mussel
scallop
krill
sea urchin
coral
cicada
silkworm, resham keeda, reshom poka
aphid
horsefly
dove, fakhta, ghughu
ibis
kookaburra
canary
lovebird
budgerigar, budgie
finch
wren
starling
jay
swift
condor
osprey
cassowary
kiwi
cormorant, pankouri
spoonbill
moorhen
coot
jacana
plover
sandpiper
tern
barbet
roller, neelkanth, indian roller, nilkontho
shrike
babbler
munia
weaver bird, baya, babui
tailorbird, tuntuni
treepie, harichacha
monal, himalayan monal
tragopan
pheasant, kalij pheasant
grouse
guineafowl
dodo
dinosaur
mammoth
doyel, magpie robin, oriental magpie robin
waterhen, dahuk, white breasted waterhen
barramundi, bhetki, vetki
pabda
chitol
tangra
koi, koi fish
`;

const PRODUCE = `
mango, aam
apple, seb, aapel
banana, kela, kola, kala
potato, aloo, aaloo, alu, gol alu
tomato, tamatar, cherry tomato, bilati begun
onion, pyaz, pyaaz, peyaj, piyaj
orange, santra, narangi, blood orange, komola, komola lebu
grape, angoor, grapes, angur
carrot, gajar, gajor
watermelon, tarbuz, tarbooz, tormuj
okra, bhindi, ladyfinger, ladies finger, dhyarosh, dherosh
brinjal, baingan, eggplant, aubergine, baigan, begun
spinach, palak, palong, palong shaak
cauliflower, gobi, phool gobi, gobhi, fulkopi, phulkopi
cabbage, patta gobi, band gobi, patta gobhi, red cabbage, purple cabbage, bandhakopi, badhakopi
pea, matar, peas, mutter, motorshuti, koraishuti
papaya, papita, pepe
guava, amrud, amrood, peyara
pineapple, ananas, anaros, anarosh
strawberry
cucumber, kheera, khira, shosha, shasha
radish, mooli, muli, mulo
lemon, nimbu, lime, lebu, pati lebu, kagji lebu
pomegranate, anar, anaar, bedana, dalim
coconut, nariyal, narkel, narikel, daab
chilli, mirchi, mirch, chili, hari mirch, green chilli, lonka, kancha lonka, morich
ginger, adrak, ada
garlic, lehsun, lahsun, roshun, rosun
capsicum, shimla mirch, bell pepper
pumpkin, kaddu, sitaphal kaddu, kumro, mishti kumro
beetroot, chukandar, beet
bitter gourd, karela, bitter melon, korola, uchhe
bottle gourd, lauki, ghiya, doodhi, dudhi, lau
ridge gourd, tori, turai, torai, jhinge
sponge gourd, nenua, gilki, dhundul
snake gourd, chichinda, chichinge
pointed gourd, parwal, parval, potol
ash gourd, petha, winter melon, chalkumro
ivy gourd, kundru, tindora, tendli, telakucha
apple gourd, tinda
spine gourd, kakrol, kantola, kankoda, kankrol
jackfruit, kathal, kanthal, echor, enchor
custard apple, sitaphal, sharifa, ata
sapodilla, chikoo, chiku, sapota, cheeku, sobeda, sofeda
java plum, jamun, jaam, kalo jaam
lychee, litchi, leechi, lichu
jujube, ber, kul, boroi
gooseberry, amla, aonla, amloki
tamarind, imli, tetul, tentul
sweet lime, mosambi, mausambi, musambi, mosambi lebu
muskmelon, kharbuja, kharbooja, phuti, bangi
cantaloupe
pear, nashpati
peach, aadoo, aadu, aru
plum, aloo bukhara
apricot, khubani, khumani
cherry
kiwi, kiwifruit
fig, anjeer, dumur
date, khajoor, khajur, khejur
mulberry, shahtoot, shehtoot, tut
blueberry
raspberry
blackberry
cranberry
star fruit, kamrakh, carambola, kamranga
dragon fruit, kamalam, pitaya
passion fruit
avocado, butter fruit
wood apple, bael, bel, kaitha, kodbel, kotbel
phalsa, falsa
karonda, karvanda, koromcha
kokum
jicama, mishrikand
water chestnut, singhara, paniphal
palmyra palm fruit, tadgola, ice apple, taal, nungu, talshansh, tal shash
rambutan
mangosteen
durian
persimmon, ram phal, japani phal
grapefruit
pomelo, chakotra, batabi lebu, jambura
tangerine
clementine
kinnow, kinu
sugarcane, ganna, akh
sweet potato, shakarkand, ranga alu, mishti alu
taro, arbi, arvi, colocasia, kochu
elephant foot yam, jimikand, suran, yam, ole, ol
cassava, tapioca, shimul alu
lotus root, kamal kakdi, kamalgatta, bhein
drumstick, sahjan, moringa, sehjan, shojne danta, sojne danta, shojne
turnip, shalgam, shaljam, shalgom
kohlrabi, ganth gobi, knol khol, olkopi
cluster beans, gwar, guar
french beans, beans, green beans, fansi
broad beans, sem, papdi, shim
fenugreek, methi, methi shaak
mustard greens, sarson, shorshe shaak
coriander, dhaniya, dhania, cilantro, dhonepata
mint, pudina
curry leaves, kadi patta, kari patta, kari pata
amaranth, chaulai, lal saag, red spinach, tambdi bhaji, lal shaak, notey shaak
bathua, beto shaak
sorrel, gongura, ambadi
dill, sowa, suva
colocasia leaves, arbi patta, kochu shaak
spring onion, hara pyaz, scallion, peyaj koli
corn, bhutta, makka, maize, sweet corn, baby corn
mushroom, khumb, dhingri, byanger chhata
broccoli
lettuce, salad patta
celery
zucchini
asparagus
artichoke
leek
kale
parsley
rocket, arugula
basil, tulsi, tulshi
bok choy
brussels sprouts
fennel, saunf, mouri
bamboo shoot, bans, khorisa
raw banana, kachcha kela, plantain, kanchkola, kachkola
banana flower, mocha
raw mango, kairi, keri, kachcha aam, kancha aam
raw papaya, kachcha papita, kancha pepe
snake cucumber, kakdi, kakri
melon
olive, jaitoon
gondhoraj lemon, gondhoraj lebu
bird cherry, kaphal, bayberry
rhododendron, buransh
sea buckthorn, leh berry
turmeric, haldi, holud
peanut, moongphali, groundnut, chinabadam
nectarine
cape gooseberry, rasbhari
black currant
breadfruit
soursop, lakshman phal
longan
loquat, lokat
quince
hog plum, amra, ambarella, aamra
star gooseberry, harfarauri, orboroi
bilimbi, bimbli
mahua
tendu
chayote, chow chow
parsnip
horseradish
swiss chard, chard
watercress
water spinach, kalmi saag, kalmi, kolmi shaak
malabar spinach, poi saag, pui shaak, pui
purslane, kulfa
chana saag
banana stem, thor
snow peas
cowpea, lobia, barbati, yardlong beans, borboti
chickpea, chana, chhola
soybean, soyabean
bhut jolokia, ghost pepper, naga morich
jalapeno
gherkin
fiddlehead fern, lingru, dhekia, dheki shaak
ker
sangri
lemongrass
galangal
elderberry
mandarin
chicory
raisin, kishmish
rose apple, jamrul, wax apple
burmese grape, lotkon, latka
elephant apple, chalta
jute leaves, paat shaak, nalta shaak
`;

const COUNTRY = `
India, Bharat, Hindustan
America, USA, United States, US, United States of America
Pakistan
China
Japan
Australia
Canada
England
France
Germany
Russia
Brazil
Italy
Nepal
Sri Lanka
Bangladesh
Spain
South Africa
Singapore
Thailand
United Arab Emirates, UAE, Emirates
United Kingdom, UK, Britain, Great Britain
New Zealand
Switzerland
Mexico
Argentina
Egypt
Bhutan
Maldives
Afghanistan
Iran
Iraq
Saudi Arabia
Israel
South Korea, Korea
North Korea
Malaysia
Indonesia
Vietnam
Myanmar, Burma
Turkey, Turkiye
Greece
Portugal
Netherlands, Holland
Belgium
Sweden
Norway
Finland
Denmark
Ireland
Scotland
Wales
Iceland
Poland
Ukraine
Austria
Hungary
Czech Republic, Czechia
Croatia
Serbia
Romania
Bulgaria
Philippines
Kenya
Nigeria
Ghana
Ethiopia
Morocco
Tanzania
Uganda
Zimbabwe
Zambia
Qatar
Kuwait
Oman
Bahrain
Jordan
Lebanon
Syria
Yemen
Palestine
Cuba
Jamaica
Chile
Peru
Colombia
Venezuela
Ecuador
Bolivia
Uruguay
Paraguay
Mongolia
Kazakhstan
Uzbekistan
Tajikistan
Turkmenistan
Kyrgyzstan
Azerbaijan
Armenia
Georgia
Belarus
Lithuania
Latvia
Estonia
Slovakia
Slovenia
Bosnia and Herzegovina, Bosnia
Montenegro
Albania
North Macedonia, Macedonia
Kosovo
Moldova
Luxembourg
Monaco
Malta
Cyprus
Vatican City, Vatican
San Marino
Liechtenstein
Andorra
Cambodia
Laos
Taiwan
Brunei
Timor Leste, East Timor
Papua New Guinea
Fiji
Samoa
Tonga
Vanuatu
Tuvalu
Kiribati
Nauru
Palau
Micronesia
Marshall Islands
Solomon Islands
Mauritius
Seychelles
Madagascar
Comoros
Algeria
Tunisia
Libya
Sudan
South Sudan
Somalia
Djibouti
Eritrea
Rwanda
Burundi
Congo, DR Congo, Democratic Republic of the Congo, Republic of the Congo
Cameroon
Gabon
Angola
Namibia
Botswana
Mozambique
Malawi
Lesotho
Eswatini, Swaziland
Senegal
Mali
Niger
Chad
Benin
Togo
Ivory Coast, Cote d'Ivoire
Liberia
Sierra Leone
Guinea
Guinea Bissau
Equatorial Guinea
Gambia, The Gambia
Burkina Faso
Mauritania
Cape Verde, Cabo Verde
Sao Tome and Principe, Sao Tome
Central African Republic
Guatemala
Honduras
El Salvador
Nicaragua
Costa Rica
Panama
Belize
Haiti
Dominican Republic
Bahamas, The Bahamas
Barbados
Trinidad and Tobago, Trinidad
Grenada
Saint Lucia, St Lucia
Dominica
Antigua and Barbuda, Antigua
Saint Kitts and Nevis, St Kitts and Nevis, St Kitts
Saint Vincent and the Grenadines, St Vincent
Guyana
Suriname
Greenland
`;

const INSTRUMENT = `
guitar
sitar
tabla
piano
flute, bansuri, venu, bansi, murali
violin, fiddle
harmonium
veena, vina, saraswati veena
drums, drum, drum kit
dholak, dholki, naal, dholaki
tasha, dhol tasha | Maharashtra
dhol
sarod
santoor, santur
shehnai, shenai
mridangam
ghatam, matka, ghada
sarangi
keyboard, synthesizer, casio, synth, electric keyboard
saxophone, sax
trumpet
ukulele, ukelele
harmonica, mouth organ
ektara, iktara, gopichand | Bengal
dotara, dotar | Bengal and Assam
khol, mridanga, shri khol | Bengal, Assam and Odisha
dhak | Bengal
kansi, kanshi, kansor ghonta | Bengal
esraj | Bengal
dilruba | Punjab
taus | Punjab
tumbi | Punjab
algoza, algoja | Punjab and Rajasthan
chimta | Punjab
bugchu | Punjab
rubab, rabab | Kashmir
saz e kashmir | Kashmir
tumbaknari, tumbaknaer | Kashmir
tanpura, tambura, tanpuri
nadaswaram, nagaswaram | South India
thavil | South India
kanjira | South India
morsing, morchang, murchang, jew's harp
chenda | Kerala
maddalam | Kerala
edakka, idakka | Kerala
kombu, kombu pattu | Kerala
kurumkuzhal, kuzhal | Kerala
timila, thimila | Kerala
villu, villadi vadyam | Tamil Nadu
parai, thappu, tappu | Tamil Nadu
urumi, urumee | Tamil Nadu
udukkai | Tamil Nadu
yazh, yaazh | Tamil Nadu
gottuvadyam, chitravina, chitra veena | South India
rudra veena, been
mohan veena
vichitra veena
swarmandal, surmandal
surbahar
pakhawaj, pakhavaj
pung | Manipur
pena | Manipur
bihu dhol | Assam
pepa | Assam
gogona, gagana | Assam
toka | Assam
bhortal | Assam
duitara | Meghalaya
tangmuri | Meghalaya
khuang | Mizoram
madal, maadal
damphu | Sikkim
sarinda
kamaicha, kamayacha | Rajasthan
ravanahatha, ravanhatta, ravanahattha | Rajasthan
khartal, kartal | Rajasthan
bhapang | Rajasthan
satara | Rajasthan
nagara, nagada, nakkara, naqqara
damaru, damru
dhamsa | Jharkhand and West Bengal
mandar, madol | Jharkhand
banam | Odisha and Jharkhand
gini | Odisha
mardala | Odisha
gubguba, khamak, anandalahari | Bengal
dafli, daf, duff
dimdi
halgi | Maharashtra
tutari | Maharashtra
sambal | Maharashtra
tuntuna | Maharashtra
lezim, lejim | Maharashtra
manjira, taal, manjeera
jhanjh, jhaanj
ghungroo, ghunghru
jal tarang
shankh, conch, shankha
pungi, bin, pungee
ghanta, bell
bulbul tarang
turhi
ransingha, narsingha | Himachal Pradesh and Uttarakhand
karnal | Himachal Pradesh
hudka, hurka | Uttarakhand
dugdugi
dappu | Andhra Pradesh and Telangana
burra, burrakatha | Andhra Pradesh and Telangana
dollu | Karnataka
kamsale | Karnataka
ghumot | Goa
clarinet, clarionet
oboe
bassoon
piccolo
recorder
trombone
tuba
french horn, horn
bugle
cornet
cello, violoncello
viola
double bass, bass, contrabass
bass guitar
electric guitar
banjo
mandolin
lute
lyre
harp
zither
bouzouki
balalaika
oud
accordion
concertina
bagpipe, bagpipes, mashak, mushak baja
didgeridoo
kalimba, mbira
xylophone
marimba
vibraphone
glockenspiel
timpani
tambourine
triangle
cymbals, cymbal
gong
maracas
castanets
bongo, bongos
conga, congas
djembe
cajon
snare drum
octapad
organ
pipe organ
harpsichord
clavichord
theremin
ocarina
pan flute
kazoo
whistle, seeti
handpan, hang
steelpan
erhu
koto
shamisen
shruti box, surpeti
melodica
autoharp
dulcimer
hurdy gurdy
darbuka
taiko
sousaphone
euphonium
flugelhorn
pipa
guzheng
setar
qanun, kanun
ney
bass drum
hi hat
tom tom
cowbell
woodblock
shaker
rainstick
keytar
drum machine
steel guitar, slide guitar
vuvuzela
sur shringar
tar shehnai
jantar | Rajasthan
bankia | Rajasthan
nagphani
`;

export const TOPICS = [
  { id: 'mithai', name: 'Mithai', one: 'mithai', ask: 'any mithai', hi: 'मिठाई', bn: 'মিষ্টি', te: 'మిఠాయి', words: MITHAI },
  { id: 'city', name: 'Indian city', one: 'Indian city', ask: 'any Indian city or town', hi: 'शहर', bn: 'শহর', te: 'నగరం', words: CITY },
  { id: 'animal', name: 'Animal', one: 'animal', ask: 'any animal, in English, Hindi or Bengali', hi: 'जानवर', bn: 'প্রাণী', te: 'జంతువు', words: ANIMAL },
  { id: 'dish', name: 'Indian dish', one: 'dish', ask: 'any Indian dish that isn’t a sweet', hi: 'व्यंजन', bn: 'খাবার', te: 'వంటకం', words: DISH },
  { id: 'country', name: 'Country', one: 'country', ask: 'any country', hi: 'देश', bn: 'দেশ', te: 'దేశం', words: COUNTRY },
  { id: 'produce', name: 'Fruit or vegetable', one: 'fruit or vegetable', ask: 'any fruit or vegetable, in English, Hindi or Bengali', hi: 'फल, सब्ज़ी', bn: 'ফল, সবজি', te: 'పండు, కూరగాయ', words: PRODUCE },
  { id: 'instrument', name: 'Instrument', one: 'instrument', ask: 'any musical instrument', hi: 'वाद्य', bn: 'বাদ্যযন্ত্র', te: 'వాద్యం', words: INSTRUMENT },
];

export const TOPIC_IDS = TOPICS.map((t) => t.id);
