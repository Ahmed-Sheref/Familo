export const tourSteps = [
    {
        route: '/',
        target: '.home-schedule',
        title: ['مساحتك في ٣ مراحل بسيطة', 'Your workspace in 3 simple stages'],
        body: [
            'نبدأ بالطلاب والمجموعات، بعدها الحصص، وفي الآخر الحساب والمتابعة. تقدر ترجع أو توقف الشرح في أي وقت، ومش هنحفظ أي بيانات.',
            'Start with students and groups, then lessons, then payments and follow-up. Go back or stop whenever you like. This tour saves no records.',
        ],
    },
    {
        route: '/students',
        target: '.page-actions',
        title: ['١. ضيف الطالب', '1. Add a student'],
        body: [
            'اضغط إضافة طالب واكتب اسمه. تقدر تكمل الهاتف وبيانات ولي الأمر بعدين.',
            'Choose Add student and enter a name. Phone and guardian details can wait.',
        ],
    },
    {
        route: '/groups',
        target: '.page-actions',
        title: ['٢. اختار طلاب المجموعة', '2. Choose the group’s students'],
        body: [
            'من مجموعة جديدة، اكتب الاسم واختار طلاب مسجلين أو أضف أسماء جديدة. بعد الحفظ هتفتح صفحة المجموعة بطلابها.',
            'Open New group, enter its name, and choose registered students or add new names. Saving opens the group with its members.',
        ],
    },
    {
        route: '/schedule',
        target: '.book-heading-actions',
        title: ['٣. احجز موعد الحصة', '3. Book a lesson time'],
        body: [
            'اختار إضافة موعد، وحدد الطالب أو المجموعة والوقت. عند أول حجز حدد نظام الحساب. الحجز وحده لا يحسب حصة.',
            'Choose Schedule a lesson, select the student or group and time, and set billing when first needed. Booking alone does not count a lesson.',
        ],
    },
    {
        route: '/schedule',
        target: '.schedule-card',
        fallback: '.book-page-heading',
        title: ['٤. أكد الحضور', '4. Confirm attendance'],
        body: [
            'عند الحصة اختار تسجيل الحضور: الكل حاضر، أو حدد الغائبين، ثم أكد. في دورة الحصص، عداد كل طالب حاضر يزيد حصة واحدة.',
            'Choose Record attendance: everyone present, or select absences, then confirm. In lesson cycles, each present student’s count increases by one.',
        ],
    },
    {
        route: '/schedule',
        target: '.schedule-card.is-scheduled .schedule-actions-menu',
        fallback: '.book-page-heading',
        title: ['لو الموعد اتغيّر: تأجيل الحصة', 'If the time changes: postpone'],
        body: [
            'افتح خيارات الحصة المجدولة ← تأجيل الحصة. اختار موعدًا بديلًا، أو حدده لاحقًا. التأجيل لا يزيد العداد.',
            'Open a scheduled lesson’s options → Postpone lesson. Choose a replacement time or arrange it later. Postponement leaves the count unchanged.',
        ],
        example: [
            'مثال: الطالب عنده ٢ من ٤. بعد التأجيل: يفضل ٢ من ٤.',
            'Example: 2 of 4 lessons before postponement → still 2 of 4 afterwards.',
        ],
    },
    {
        route: '/schedule',
        target:
            '.schedule-card.is-postponed .schedule-actions-menu, .schedule-card.is-completed .schedule-actions-menu',
        fallback: '.book-page-heading',
        title: ['لما تحدد البديل: الحصة التعويضية', 'When you arrange a replacement: makeup'],
        body: [
            'لو الحصة المؤجلة لسه مالهاش بديل، اختار حصة تعويضية من خياراتها وحدد الموعد. ربطها بالأصل يمنع حساب الحصة مرتين.',
            'If a postponed lesson has no replacement yet, choose Makeup lesson from its options and set the time. Its link to the original prevents double counting.',
        ],
        example: [
            'مثال: العداد ٢ من ٤. بعد حضور التعويض وتأكيده: ٣ من ٤.',
            'Example: 2 of 4 → confirm attendance at the replacement → 3 of 4.',
        ],
    },
    {
        route: '/notebooks',
        target: '.book-page-heading',
        title: ['راجع تقدم كل طالب', 'Review each student’s progress'],
        body: [
            'افتح سجل المجموعة أو الطالب لمراجعة الحضور والدورات. كل طالب له عداد مستقل، حتى لو انضم للمجموعة متأخرًا.',
            'Open the group or student register to review attendance and cycles. Every student has their own count, including late joiners.',
        ],
    },
    {
        route: '/collection',
        target: '.account-directory',
        title: ['استلم الدفعة', 'Record a payment'],
        body: [
            'اختار الطالب لعرض حسابه. في دورة الحصص، المبلغ يستحق لما يكمل عدد حصصه. تقدر تسجل دفعة كاملة أو جزئية. في الترم، الاستحقاق آخر يوم فيه.',
            'Select a student to open their account. Lesson-cycle payment is due when their count is complete. Record a full or partial payment. Term billing is due on its final day.',
        ],
    },
    {
        route: '/collection',
        target: '.account-directory',
        title: ['شارك المتابعة مع ولي الأمر', 'Share progress with the parent'],
        body: [
            'من حساب الطالب افتح ملخص لولي الأمر. راجع الرسالة وانسخها لإرسالها بنفسك؛ فيها الحضور والتأجيل والتعويض، بدون الملاحظات الخاصة أو المطالبات المالية.',
            'Open Parent summary from the student account. Review and copy the attendance, postponement and makeup summary to send yourself. Private notes and financial demands stay out.',
        ],
    },
    {
        route: '/settings',
        target: '.notebook-main h1',
        title: ['جاهز تبدأ', 'You’re ready to start'],
        body: [
            'من الإعدادات راجع العملة والتوقيت واحتفظ بنسخة احتياطية. اضغط ابدأ الاستخدام وهنرجعك للمكان اللي بدأت منه. وزر شرح البرنامج موجود وقت ما تحتاجه.',
            'Review currency, timezone and backups in Settings. Finish to return to where you started. Start tutorial is always there when you need it.',
        ],
    },
] as const;
