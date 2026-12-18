import type { Restaurant } from '../types';

/**
 * Demo catalog only. Replace names, dishes, prices, photos and phone numbers
 * with information supplied and authorized by each restaurant owner.
 * WhatsApp order dispatch is disabled for demo records until the owner has
 * explicitly opted in and the correct international number is configured.
 */
export const restaurants: Restaurant[] = [
  {
    id: 'dar-el-bayt',
    name: 'مذاق الدار',
    cuisine: 'تقليدي',
    description: 'أطباق جزائرية محضّرة بوصفات بيتية ومكوّنات طازجة.',
    location: 'الجزائر العاصمة',
    deliveryMinutes: '35–50 دقيقة',
    image: '/images/couscous.webp',
    whatsappNumber: '',
    whatsappOptIn: false,
    demo: true,
    dishes: [
      { id: 'couscous-veg', name: 'كسكس بالخضار', description: 'كسكس تقليدي مع خضار موسمية ومرق غني.', price: 950, image: '/images/couscous.webp', badge: 'الأكثر طلبًا' },
      { id: 'tajine-dar', name: 'طاجين الدار', description: 'لحم طري وخضار مطهوة على مهل.', price: 1350, image: '/images/tagine.jpg' },
      { id: 'rechta', name: 'رشتة بالدجاج', description: 'رشتة طازجة مع مرق أبيض ولمسة قرفة.', price: 1100, image: '/images/dish-home.jpeg' },
      { id: 'chorba', name: 'شربة فريك', description: 'شربة دافئة بالأعشاب والليمون.', price: 450, image: '/images/tagine.jpg' }
    ]
  },
  {
    id: 'saj-grill',
    name: 'ركن المشاوي',
    cuisine: 'مشاوي',
    description: 'مشاوي على الفحم وسندويتشات تُحضّر عند الطلب.',
    location: 'باب الزوار',
    deliveryMinutes: '25–40 دقيقة',
    image: '/images/shawarma.jpg',
    whatsappNumber: '',
    whatsappOptIn: false,
    demo: true,
    dishes: [
      { id: 'shawarma', name: 'شاورما الدار', description: 'دجاج متبّل، خبز طري، صلصة وثوم.', price: 800, image: '/images/shawarma.jpg', badge: 'اختيار الشيف' },
      { id: 'grill-mix', name: 'مشاوي مشكلة', description: 'تشكيلة مشاوي مع سلطة وخبز.', price: 1750, image: '/images/tagine.jpg' },
      { id: 'brochettes', name: 'أسياخ دجاج', description: 'قطع دجاج مشوية مع بطاطا محمّرة.', price: 1150, image: '/images/shawarma.jpg' }
    ]
  },
  {
    id: 'pizza-corner',
    name: 'بيتزا وركن',
    cuisine: 'وجبات سريعة',
    description: 'بيتزا وسندويتشات ساخنة بأحجام تناسب الجميع.',
    location: 'الحراش',
    deliveryMinutes: '30–45 دقيقة',
    image: '/images/dish-home.jpeg',
    whatsappNumber: '',
    whatsappOptIn: false,
    demo: true,
    dishes: [
      { id: 'pizza-margherita', name: 'بيتزا مارغريتا', description: 'صلصة طماطم، جبن موزاريلا وريحان.', price: 850, image: '/images/dish-home.jpeg' },
      { id: 'pizza-chicken', name: 'بيتزا الدجاج', description: 'دجاج متبّل، فلفل، زيتون وجبن.', price: 1250, image: '/images/tagine.jpg', badge: 'جديد' },
      { id: 'sandwich-crispy', name: 'سندويتش كريسبي', description: 'دجاج مقرمش مع صلصة خاصة وبطاطا.', price: 700, image: '/images/shawarma.jpg' }
    ]
  },
  {
    id: 'sweet-house',
    name: 'حلويات البهجة',
    cuisine: 'حلويات',
    description: 'حلويات تقليدية ومخبوزات طازجة للمناسبات وكل يوم.',
    location: 'وسط المدينة',
    deliveryMinutes: '20–35 دقيقة',
    image: '/images/tagine.jpg',
    whatsappNumber: '',
    whatsappOptIn: false,
    demo: true,
    dishes: [
      { id: 'assida', name: 'قلب اللوز', description: 'قطعة غنية باللوز ومُحضّرة يوميًا.', price: 250, image: '/images/dish-home.jpeg' },
      { id: 'makroud', name: 'مقروط العسل', description: 'سميد طري، تمر وعسل.', price: 300, image: '/images/couscous.webp' },
      { id: 'mini-cakes', name: 'علبة حلويات مشكلة', description: 'تشكيلة صغيرة للمشاركة مع العائلة.', price: 950, image: '/images/tagine.jpg', badge: 'مناسب للضيافة' }
    ]
  }
];
