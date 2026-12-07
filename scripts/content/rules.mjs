// قواعد محرك الفضائل — يُولَّد منها virtue_rules.json
// ruleType: per_recitation | per_group | daily_threshold | morning_threshold | evening_threshold | conditional | qualitative | no_numeric
// rewardType: tree | palm | qasr | bayt | kanz | hasanat | salawat | qualitative
// rewardQuantity: يُملأ فقط إذا ورد العدد نصاً في الحديث. calcNote: بيان طريقة الحساب.
// symbol: رمز الحديقة (رمزي فقط، ليس تصويراً للجنة).

const r = (o) => ({ status: 'published', groupSize: null, groupScope: null, threshold: null, rewardQuantity: null, rewardUnit: null, symbol: null, conditions: null, ...o });

export const rules = [
  ...['subhanallah', 'alhamdulillah', 'la_ilaha_illallah', 'allahu_akbar'].map((itemId) =>
    r({ id: `r_ghiras_${itemId}`, itemId, ruleType: 'per_recitation', rewardType: 'tree', rewardQuantity: 1, rewardUnit: 'غرسة',
      hadithId: 'h_ghiras_abuhurayra', symbol: 'tree',
      calcNote: 'لكل كلمة من الأربع غرسة؛ لنص «يُغرَس لك بكل واحدة شجرة في الجنة». الرقم سجل تنظيمي لما أبلغت عنه، لا إثبات لحصول الأجر.' })),
  r({ id: 'r_ghiras_baqiyat', itemId: 'baqiyat', ruleType: 'per_recitation', rewardType: 'tree', rewardQuantity: 4, rewardUnit: 'غرسة', hadithId: 'h_ghiras_abuhurayra', symbol: 'tree',
    calcNote: 'الجملة الواحدة تشمل الكلمات الأربع، فتُسجَّل أربع غراس؛ لنص «بكل واحدة شجرة».' }),
  r({ id: 'r_palm', itemId: 'subhan_azim_wabihamdih', ruleType: 'per_recitation', rewardType: 'palm', rewardQuantity: 1, rewardUnit: 'نخلة', hadithId: 'h_palm', symbol: 'palm',
    calcNote: 'لكل مرة نخلة؛ لنص «من قال… غُرست له نخلة في الجنة».' }),
  r({ id: 'r_ikhlas_qasr', itemId: 'ikhlas', ruleType: 'per_group', groupSize: 10, groupScope: 'day', rewardType: 'qasr', rewardQuantity: 1, rewardUnit: 'قصر', hadithId: 'h_ikhlas_10', symbol: 'house', status: 'disputed',
    calcNote: 'كل عشر قراءات مسجلة في اليوم نفسه تكمل مجموعة واحدة؛ التسع لا تكمل مجموعة، والعاشرة تكملها، والعشرون تكمل الثانية. حساب تنظيمي، والحديث مختلف في ثبوته.' }),
  r({ id: 'r_ikhlas_third', itemId: 'ikhlas', ruleType: 'qualitative', rewardType: 'qualitative', hadithId: 'h_ikhlas_third',
    calcNote: 'فضل نوعي: «تعدل ثلث القرآن»؛ لا يُحوَّل إلى عدد حروف أو حسنات.' }),
  r({ id: 'r_rawatib_bayt', itemId: 'rawatib', ruleType: 'daily_threshold', threshold: 12, groupScope: 'day', rewardType: 'bayt', rewardQuantity: 1, rewardUnit: 'بيت', hadithId: 'h_rawatib_muslim', symbol: 'pavilion',
    calcNote: 'يُسجَّل اليوم مكتملاً إذا بلغ مجموع ركعات السنن الرواتب المسجلة فيه ثنتي عشرة ركعة.' }),
  r({ id: 'r_hawqala_kanz', itemId: 'hawqala', ruleType: 'qualitative', rewardType: 'kanz', hadithId: 'h_hawqala', symbol: 'gem',
    calcNote: 'وصف الحديثُ الكلمةَ بأنها «كنز من كنوز الجنة» ولم يذكر عدداً؛ رمز الجوهرة في الحديقة يمثل تسجيلك للذكر فقط.' }),
  r({ id: 'r_tasbih_100', itemId: 'subhanallah', ruleType: 'daily_threshold', threshold: 100, groupScope: 'day', rewardType: 'qualitative', hadithId: 'h_tasbih_100_1000',
    calcNote: 'إذا بلغ التسبيح المسجل في اليوم مائة: «يُكتب له ألف حسنة أو يُحطّ عنه ألف خطيئة» كما في لفظ مسلم. لفظ «أو» يحتمل التخيير أو التنويع، فلا يعرض التطبيق رقماً للحسنات هنا، ويكتفي بنص الحديث.' }),
  r({ id: 'r_tahlil_100', itemId: 'tahlil_full', ruleType: 'daily_threshold', threshold: 100, groupScope: 'day', rewardType: 'hasanat', rewardQuantity: 100, rewardUnit: 'حسنة', hadithId: 'h_tahlil_100',
    calcNote: 'إذا بلغ المسجل في اليوم مائة: «كُتبت له مائة حسنة، ومُحيت عنه مائة سيئة، وكانت له عدل عشر رقاب، وحرزاً من الشيطان». تُعرض الحسنات المائة وحدها رقماً، والباقي نصاً.' }),
  r({ id: 'r_tahlil_10', itemId: 'tahlil_full', ruleType: 'daily_threshold', threshold: 10, groupScope: 'day', rewardType: 'qualitative', hadithId: 'h_tahlil_10',
    calcNote: 'عشر مرات: «كان كمن أعتق أربعة أنفس من ولد إسماعيل» (لفظ مسلم).' }),
  r({ id: 'r_subhan_wabihamdih_100', itemId: 'subhan_wabihamdih', ruleType: 'daily_threshold', threshold: 100, groupScope: 'day', rewardType: 'qualitative', hadithId: 'h_subhan_wabihamdih_100',
    calcNote: 'مائة مرة في يوم: «حُطّت خطاياه وإن كانت مثل زبد البحر». لا يدّعي التطبيق محو ذنب بعينه.' }),
  r({ id: 'r_subhan_wabihamdih_morning', itemId: 'subhan_wabihamdih', ruleType: 'morning_threshold', threshold: 100, rewardType: 'qualitative', hadithId: 'h_subhan_me_100',
    calcNote: 'مائة مرة حين يصبح.' }),
  r({ id: 'r_subhan_wabihamdih_evening', itemId: 'subhan_wabihamdih', ruleType: 'evening_threshold', threshold: 100, rewardType: 'qualitative', hadithId: 'h_subhan_me_100',
    calcNote: 'مائة مرة حين يمسي.' }),
  ...['salawat', 'salawat_ibrahimiyya'].map((itemId) =>
    r({ id: `r_salawat_${itemId}`, itemId, ruleType: 'per_recitation', rewardType: 'salawat', rewardQuantity: 10, rewardUnit: 'صلاة من الله', hadithId: 'h_salawat_10',
      calcNote: '«من صلّى عليّ واحدة صلّى الله عليه بها عشراً». تُعرض «صلوات من الله» ولا تُجمع مع الحسنات.' })),
  r({ id: 'r_quran_letters', itemId: 'quran_reading', ruleType: 'per_recitation', rewardType: 'hasanat', rewardQuantity: 10, rewardUnit: 'حسنة لكل حرف', hadithId: 'h_quran_letter',
    calcNote: 'عدد الحروف تقديري وفق طريقة العد الموثقة × 10؛ «الحسنة بعشر أمثالها». الأجر الفعلي والقبول عند الله.' }),
  r({ id: 'r_istighfar', itemId: 'astaghfirullah', ruleType: 'qualitative', rewardType: 'qualitative', hadithId: 'h_tuba_istighfar', symbol: 'rain',
    calcNote: 'فضل نوعي: «طوبى لمن وجد في صحيفته استغفاراً كثيراً». قطرات المطر في الحديقة مؤثر فني لا يعني محو ذنب بعينه.' }),
  r({ id: 'r_istighfar_watub', itemId: 'astaghfirullah_watub', ruleType: 'qualitative', rewardType: 'qualitative', hadithId: 'h_istighfar_70', symbol: 'rain', calcNote: 'اقتداء بالنبي ﷺ.' }),
  r({ id: 'r_sayyid', itemId: 'sayyid_istighfar', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_sayyid_istighfar', conditions: 'موقناً بها، صباحاً أو مساءً.',
    calcNote: 'فضل مشروط باليقين؛ لا يجزم التطبيق بتحققه لأحد.' }),
  r({ id: 'r_juwayriya', itemId: 'juwayriya', ruleType: 'qualitative', rewardType: 'qualitative', hadithId: 'h_juwayriya', calcNote: 'فضل نوعي في ثقل الميزان.' }),
  r({ id: 'r_kalimatan', itemId: 'kalimatan', ruleType: 'qualitative', rewardType: 'qualitative', hadithId: 'h_kalimatan', calcNote: 'فضل نوعي: ثقيلتان في الميزان.' }),
  r({ id: 'r_wudu', itemId: 'wudu_shahada', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_wudu', conditions: 'بعد إسباغ الوضوء.', calcNote: 'فضل مشروط.' }),
  r({ id: 'r_after_prayer_99', itemId: 'tamam_mia', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_after_prayer_99', conditions: 'بعد 33 تسبيحة و33 تحميدة و33 تكبيرة دبر الصلاة المكتوبة.', calcNote: 'فضل مشروط بإتمام الصيغة.' }),
  r({ id: 'r_mulk', itemId: 'mulk', ruleType: 'qualitative', rewardType: 'qualitative', hadithId: 'h_mulk', calcNote: 'فضل نوعي.' }),
  r({ id: 'r_baqara_end', itemId: 'baqara_end', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_baqara_end', conditions: 'في ليلة.', calcNote: '«كفتاه».' }),
  r({ id: 'r_kursi_sleep', itemId: 'ayat_kursi', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_kursi_sleep', conditions: 'عند النوم.', calcNote: 'حفظ من الله حتى يصبح.' }),
  r({ id: 'r_kahf', itemId: 'kahf_friday', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_kahf_friday', status: 'disputed', conditions: 'يوم الجمعة.', calcNote: 'مختلف في رفعه ووقفه.' }),
  r({ id: 'r_witr', itemId: 'witr', ruleType: 'no_numeric', rewardType: 'qualitative', hadithId: 'h_witr', calcNote: 'لا عدد للأجر.' }),
  r({ id: 'r_qiyam', itemId: 'qiyam', ruleType: 'no_numeric', rewardType: 'qualitative', hadithId: 'h_qiyam', calcNote: 'لا عدد للأجر.' }),
  r({ id: 'r_duha', itemId: 'duha', ruleType: 'no_numeric', rewardType: 'qualitative', hadithId: 'h_sadaqa_kull_tasbiha', calcNote: 'تجزئ عن صدقات المفاصل.' }),
  r({ id: 'r_arafa', itemId: 'fast_arafa', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_arafa_ashura', conditions: 'لغير الحاج.', calcNote: '«أحتسب على الله» — رجاء لا جزم.' }),
  r({ id: 'r_ashura', itemId: 'fast_ashura', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_arafa_ashura', calcNote: '«أحتسب على الله» — رجاء لا جزم.' }),
  r({ id: 'r_shawwal', itemId: 'fast_shawwal', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_shawwal', conditions: 'بعد صيام رمضان، ستة أيام.', calcNote: 'كصيام الدهر.' }),
  r({ id: 'r_sadaqa', itemId: 'sadaqa', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_sadaqa_tamra', conditions: 'من كسب طيب.', calcNote: 'لا يُحوَّل إلى رقم.' }),
  r({ id: 'r_walk_mosque', itemId: 'walk_mosque', ruleType: 'conditional', rewardType: 'qualitative', hadithId: 'h_walk_mosque', conditions: 'التطهر في البيت والمشي لفريضة.', calcNote: 'لا يحصي التطبيق الخطوات.' }),
];
