export const tourSteps = [
    {
        route: '/',
        target: '.home-schedule',
        title: ['مساحتك خطوة بخطوة', 'Your workspace, step by step'],
        body: [
            'هنمشي معًا من إضافة الطالب لحد تحصيل المستحقات، مع أمثلة للتأجيل والتعويض. الجولة للشرح فقط ولا تحفظ أي بيانات.',
            'Follow the journey from adding students to collecting payments, including postponements and makeups. This tour explains the workflow without saving any data.',
        ],
    },
    {
        route: '/students',
        target: '.page-actions',
        title: ['ابدأ بإضافة الطالب', 'Start with a student'],
        body: [
            'من إضافة طالب، اكتب الاسم. الهاتف وبيانات ولي الأمر اختيارية. الطالب المسجل يمكن اختياره لاحقًا داخل مجموعة بدون إنشاء ملف مكرر.',
            'Choose Add student and enter a name. Phone and guardian details are optional. Reuse this profile when adding the student to a group.',
        ],
    },
    {
        route: '/groups',
        target: '.page-actions',
        title: ['كوّن المجموعة بطلابها', 'Create a group with its students'],
        body: [
            'افتح مجموعة جديدة، ثم طلاب المجموعة. اختار طلابًا مسجلين أو اكتب أسماء جديدة، أو استخدم الاثنين معًا. وبعد الحفظ تقدر تضيف طلابًا آخرين من صفحة المجموعة.',
            'Open New group, then Group students. Select registered students, enter new names, or combine both. Add more students later from the group page.',
        ],
    },
    {
        route: '/schedule',
        target: '.book-heading-actions',
        title: ['احجز الحصة وحدد نظام الحساب', 'Book a lesson and set the billing arrangement'],
        body: [
            'إضافة موعد تحجز حصة فردية أو للمجموعة. عند أول حجز حدد عدد حصص الدورة وسعرها، أو نظام الترم. الحجز وحده لا يسجل حضورًا ولا يستهلك حصة.',
            'Add a lesson time for an individual or group. Set the cycle count and price, or term arrangement, when first needed. Booking alone does not record attendance or consume a lesson.',
        ],
    },
    {
        route: '/schedule',
        target: '.schedule-card.is-scheduled .schedule-actions-menu',
        fallback: '.book-page-heading',
        title: ['سيناريو: تأجيل الحصة', 'Scenario: postpone a lesson'],
        body: [
            'من خيارات الحصة المجدولة اختر تأجيل الحصة، وحدد الموعد البديل أو اختار تحديده لاحقًا. الموعد المؤجل لا يزيد عدّاد الحصص. عند وجود تعارض في الموعد الجديد لن تُحفظ العملية جزئيًا.',
            'For a scheduled lesson, open Lesson options and choose Postpone lesson. Choose a replacement time or arrange it later. Postponement does not advance the count. A conflicting replacement prevents the whole change.',
        ],
        example: [
            'مثال: طالب حضر ٢ من ٤ حصص. تأجيل موعده يترك العداد ٢ من ٤.',
            'Example: a student has attended 2 of 4 lessons. Postponing the next appointment leaves the count at 2 of 4.',
        ],
    },
    {
        route: '/schedule',
        target: '.schedule-actions-menu',
        fallback: '.book-page-heading',
        title: ['سيناريو: حصة تعويضية', 'Scenario: a makeup lesson'],
        body: [
            'للحصة المؤجلة التي لم يُحجز بديلها، افتح خيارات الحصة ثم حصة تعويضية وحدد الموعد. التعويض يظل مرتبطًا بالحصة الأصلية. لو الحصة الأصلية كانت محسوبة، الربط يمنع احتسابها مرتين.',
            'For a postponed lesson without a replacement, open Lesson options and choose Makeup lesson. Book its time and keep its link to the original lesson. If the original was already counted, the link prevents double counting.',
        ],
        example: [
            'مثال: الموعد الأصلي مؤجل والعداد ٢ من ٤. بعد تأكيد حضور البديل يصبح ٣ من ٤، وليس ٤ من ٤.',
            'Example: the original was postponed at 2 of 4. Confirming attendance at its replacement advances the count to 3 of 4, not 4 of 4.',
        ],
    },
    {
        route: '/schedule',
        target: '.schedule-card',
        fallback: '.book-page-heading',
        title: ['أكد الحضور لكل طالب', 'Confirm each student’s attendance'],
        body: [
            'اضغط تسجيل الحضور، ثم الكل حاضر أو حدد الغائبين، وبعدها أكد. في دورات الحصص تُحسب الحصة للحاضر فقط، وكل طالب في المجموعة له عدّاد مستقل.',
            'Choose Record attendance, then Everyone is present or select absent students, and confirm. In lesson cycles, attendance advances the present student’s own count. Group students progress independently.',
        ],
    },
    {
        route: '/notebooks',
        target: '.book-page-heading',
        title: ['تابع تقدم الحصص', 'Follow lesson progress'],
        body: [
            'افتح سجل المجموعة أو الطالب لمراجعة الحضور والدورات. الطالب المنضم لاحقًا يبدأ تاريخه الخاص ولا يرث حضور الحصص السابقة.',
            'Open a group or individual lesson register to review attendance and cycles. A student who joins later starts their own history without inheriting previous attendance.',
        ],
    },
    {
        route: '/collection',
        target: '.account-directory',
        title: ['من اكتمال الدورة للتحصيل', 'From a completed cycle to collection'],
        body: [
            'اختار الطالب لعرض حسابه. في نظام دورات الحصص، المبلغ يستحق عند اكتمال دورة الطالب نفسه. سجّل دفعة كاملة أو جزئية؛ كل دفعة تسدد أقدم مستحقاته أولًا. في نظام الترم يكون موعد الاستحقاق آخر يوم فيه.',
            'Select a student to open their account. A lesson cycle becomes due when that student completes it. Record a full or partial payment; receipts settle the oldest dues first. Term billing is due on the term’s final day.',
        ],
    },
    {
        route: '/collection',
        target: '.account-directory',
        title: ['جهّز ملخصًا لولي الأمر', 'Prepare a parent summary'],
        body: [
            'من حساب الطالب افتح ملخص لولي الأمر، وراجع تواريخ الحضور والتأجيل والتعويض ثم انسخ الرسالة. الملخص لا يتضمن الملاحظات الخاصة أو المطالبات المالية، والإرسال يتم بواسطتك.',
            'Open Parent summary from the student account, review attendance, postponed and makeup dates, then copy the message. It excludes private notes and financial demands. You send it yourself.',
        ],
    },
    {
        route: '/settings',
        target: '.notebook-main h1',
        title: ['الإعدادات والنسخ الاحتياطي', 'Settings and backups'],
        body: [
            'راجع العملة والتوقيت، واحتفظ بنسخة احتياطية من مساحتك. تقدر تنهي الجولة الآن وترجع لها في أي وقت من زر شرح البرنامج.',
            'Review the currency and timezone, and keep a backup of your workspace. Finish the tour now and replay it at any time using Start tutorial.',
        ],
    },
] as const;
