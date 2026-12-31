// Sample content for the demo. The photos are CC BY 2.0 and credited on the "Photo credits" screen.
import type { Lang } from '../../i18n'
import type { Kind, MemeStyle } from '../types'

type Text = Record<Lang, string>
export type Sample = {
  id: string
  name: string
  kind: Kind
  author: string
  likes: number
  focus: string
  description: Text
  credit: { author: string; url: string }
  memes: { id: string; author: string; likes: number; style: MemeStyle; top: Text; bottom: Text }[]
}

export const SAMPLES: Sample[] = [
  {
    id: 'grump',
    name: 'Hrabia',
    kind: 'cat',
    author: 'kasia.kot',
    likes: 94,
    focus: '64% 40%',
    description: {
      pl: 'Ktoś usiadł na jego fotelu.',
      en: 'Someone sat in his chair.',
    },
    credit: {
      author: 'Nick Ellis',
      url: 'https://www.flickr.com/photos/nickellis74/3800538245',
    },
    memes: [
      {
        id: 'grump-1',
        author: 'bartek.mem',
        likes: 91,
        style: 'classic',
        top: {
          pl: 'Nie jestem zły',
          en: 'I’m not angry',
        },
        bottom: {
          pl: 'jestem rozczarowany',
          en: 'just disappointed',
        },
      },
      {
        id: 'grump-2',
        author: 'ola_z_bloku',
        likes: 84,
        style: 'bubble',
        top: {
          pl: '',
          en: '',
        },
        bottom: {
          pl: 'Mówiłem: bez rosołu.',
          en: 'I said: no soup.',
        },
      },
    ],
  },
  {
    id: 'monday',
    name: 'Fałdek',
    kind: 'dog',
    author: 'psia.mama',
    likes: 88,
    focus: '40% 50%',
    description: {
      pl: 'Drzemka numer cztery.',
      en: 'Nap number four.',
    },
    credit: {
      author: 'Martin Pettitt',
      url: 'https://www.flickr.com/photos/mdpettitt/5099943728',
    },
    memes: [
      {
        id: 'monday-1',
        author: 'tomek_w',
        likes: 89,
        style: 'classic',
        top: {
          pl: 'Poniedziałek',
          en: 'It’s Monday',
        },
        bottom: {
          pl: 'ale mentalnie wciąż niedziela',
          en: 'but mentally still Sunday',
        },
      },
    ],
  },
  {
    id: 'shout',
    name: 'Alarm',
    kind: 'other',
    author: 'las.i.spolka',
    likes: 92,
    focus: '50% 40%',
    description: {
      pl: 'Zobaczył orzeszka.',
      en: 'Saw a peanut.',
    },
    credit: {
      author: 'Brian Uhreen',
      url: 'https://www.flickr.com/photos/snype451/5014007692',
    },
    memes: [
      {
        id: 'shout-1',
        author: 'bartek.mem',
        likes: 93,
        style: 'classic',
        top: {
          pl: 'Wstawaj',
          en: 'Wake up',
        },
        bottom: {
          pl: 'jest 5 rano',
          en: 'it’s 5 am',
        },
      },
      {
        id: 'shout-2',
        author: 'hania.p',
        likes: 87,
        style: 'label',
        top: {
          pl: 'Ja, gdy ktoś mówi „szybkie spotkanko”',
          en: 'Me when someone says “quick call”',
        },
        bottom: {
          pl: '',
          en: '',
        },
      },
      {
        id: 'shout-3',
        author: 'tomek_w',
        likes: 80,
        style: 'bubble',
        top: {
          pl: '',
          en: '',
        },
        bottom: {
          pl: 'KTO RUSZAŁ MOJE ORZESZKI?!',
          en: 'WHO TOUCHED MY NUTS?!',
        },
      },
    ],
  },
  {
    id: 'desk',
    name: 'Prezes',
    kind: 'cat',
    author: 'biuro.kot',
    likes: 86,
    focus: '78% 50%',
    description: {
      pl: 'Praca zdalna, dzień trzeci.',
      en: 'Remote work, day three.',
    },
    credit: {
      author: 'Ezio Longo',
      url: 'https://www.flickr.com/photos/lufial/6280170773',
    },
    memes: [
      {
        id: 'desk-1',
        author: 'bartek.mem',
        likes: 85,
        style: 'classic',
        top: {
          pl: 'Raport będzie',
          en: 'You’ll get the report',
        },
        bottom: {
          pl: 'jak wstanę',
          en: 'when I get up',
        },
      },
      {
        id: 'desk-2',
        author: 'hania.p',
        likes: 82,
        style: 'bubble',
        top: {
          pl: '',
          en: '',
        },
        bottom: {
          pl: 'Jestem na spotkaniu.',
          en: 'I’m in a meeting.',
        },
      },
      {
        id: 'desk-3',
        author: 'tomek_w',
        likes: 79,
        style: 'label',
        top: {
          pl: 'Mój urlop, dzień pierwszy',
          en: 'My holiday, day one',
        },
        bottom: {
          pl: '',
          en: '',
        },
      },
    ],
  },
  {
    id: 'wave',
    name: 'Hania',
    kind: 'other',
    author: 'las.i.spolka',
    likes: 90,
    focus: '58% 40%',
    description: {
      pl: 'Zawsze się wita.',
      en: 'Always says hello.',
    },
    credit: {
      author: 'liesvanrompaey',
      url: 'https://www.flickr.com/photos/liesvanrompaey/8987115306',
    },
    memes: [
      {
        id: 'wave-1',
        author: 'ola_z_bloku',
        likes: 92,
        style: 'bubble',
        top: {
          pl: '',
          en: '',
        },
        bottom: {
          pl: 'Dzień dobry, ja w sprawie orzeszków.',
          en: 'Hello, I’m here about the nuts.',
        },
      },
    ],
  },
  {
    id: 'scream',
    name: 'Mruk',
    kind: 'cat',
    author: 'kasia.kot',
    likes: 89,
    focus: '50% 60%',
    description: {
      pl: 'Miska jest w połowie pusta.',
      en: 'The bowl is half empty.',
    },
    credit: {
      author: 'Dan4th Nicholas',
      url: 'https://www.flickr.com/photos/dan4th/2273626372',
    },
    memes: [
      {
        id: 'scream-1',
        author: 'hania.p',
        likes: 90,
        style: 'classic',
        top: {
          pl: 'Miska pusta',
          en: 'Bowl empty',
        },
        bottom: {
          pl: 'od trzech minut',
          en: 'for three minutes',
        },
      },
    ],
  },
  {
    id: 'nope',
    name: 'Bronek',
    kind: 'dog',
    author: 'psia.mama',
    likes: 81,
    focus: '50% 40%',
    description: {
      pl: 'Usłyszał słowo „kąpiel”.',
      en: 'Heard the word “bath”.',
    },
    credit: {
      author: 'Fermented Thoughts',
      url: 'https://www.flickr.com/photos/fermentedthoughts/4944034504',
    },
    memes: [
      {
        id: 'nope-1',
        author: 'tomek_w',
        likes: 88,
        style: 'classic',
        top: {
          pl: 'Miał być spacer',
          en: 'You said walk',
        },
        bottom: {
          pl: 'a był weterynarz',
          en: 'it was the vet',
        },
      },
    ],
  },
  {
    id: 'owl',
    name: 'Kierownik',
    kind: 'other',
    author: 'pan.sowa',
    likes: 83,
    focus: '30% 20%',
    description: {
      pl: 'Patrzy, czy pracujesz.',
      en: 'Checking that you work.',
    },
    credit: {
      author: 'Steve Jurvetson',
      url: 'https://www.flickr.com/photos/jurvetson/159436192',
    },
    memes: [],
  },
  {
    id: 'trio',
    name: 'Bracia K.',
    kind: 'dog',
    author: 'psia.mama',
    likes: 95,
    focus: '50% 50%',
    description: {
      pl: 'Trzech braci, jeden mózg.',
      en: 'Three brothers, one brain.',
    },
    credit: {
      author: 'Kinjeng Submiter',
      url: 'https://www.flickr.com/photos/kinjengsubmiter/4215831807',
    },
    memes: [],
  },
  {
    id: 'judge',
    name: 'Rudy',
    kind: 'cat',
    author: 'kasia.kot',
    likes: 87,
    focus: '50% 50%',
    description: {
      pl: 'Widział, kto opróżnił lodówkę.',
      en: 'Saw who emptied the fridge.',
    },
    credit: {
      author: 'Sergey Vladimirov',
      url: 'https://www.flickr.com/photos/vlsergey/4195986266',
    },
    memes: [
      {
        id: 'judge-1',
        author: 'ola_z_bloku',
        likes: 86,
        style: 'classic',
        top: {
          pl: 'Czwarta kanapka?',
          en: 'A fourth sandwich?',
        },
        bottom: {
          pl: 'No proszę.',
          en: 'Well, well.',
        },
      },
    ],
  },
  {
    id: 'nose',
    name: 'Szeryf',
    kind: 'other',
    author: 'las.i.spolka',
    likes: 93,
    focus: '38% 40%',
    description: {
      pl: 'Podobno masz kanapkę.',
      en: 'Hears you have a sandwich.',
    },
    credit: {
      author: 'Paxson Woelber',
      url: 'https://www.flickr.com/photos/paxson_woelber/9269401115',
    },
    memes: [],
  },
  {
    id: 'hamster',
    name: 'Bułka',
    kind: 'other',
    author: 'chomik.info',
    likes: 84,
    focus: '85% 45%',
    description: {
      pl: 'Właśnie sprząta. Naprawdę.',
      en: 'Is cleaning. Really.',
    },
    credit: {
      author: 'wsilver',
      url: 'https://www.flickr.com/photos/psycho-pics/3079172298',
    },
    memes: [],
  },
  {
    id: 'tongue',
    name: 'Zofia',
    kind: 'cat',
    author: 'kasia.kot',
    likes: 78,
    focus: '42% 40%',
    description: {
      pl: 'Rozmawia z gołębiem.',
      en: 'Talking to a pigeon.',
    },
    credit: {
      author: 'rochelle hartman',
      url: 'https://www.flickr.com/photos/tinfoilraccoon/6020332300',
    },
    memes: [],
  },
  {
    id: 'fox',
    name: 'Śnieżka',
    kind: 'other',
    author: 'las.i.spolka',
    likes: 85,
    focus: '20% 30%',
    description: {
      pl: 'Pozuje do dowodu.',
      en: 'Posing for an ID photo.',
    },
    credit: {
      author: 'Neil McIntosh',
      url: 'https://www.flickr.com/photos/harlequeen/6785202305',
    },
    memes: [],
  },
  {
    id: 'nap',
    name: 'Zbyszek',
    kind: 'other',
    author: 'las.i.spolka',
    likes: 88,
    focus: '45% 50%',
    description: {
      pl: 'Jeszcze pięć minut.',
      en: 'Five more minutes.',
    },
    credit: {
      author: 'HaPe_Gera',
      url: 'https://www.flickr.com/photos/hape_gera/197200962',
    },
    memes: [],
  },
  {
    id: 'lama',
    name: 'Lucjan',
    kind: 'other',
    author: 'farma.pl',
    likes: 80,
    focus: '42% 50%',
    description: {
      pl: 'Dieta liściasta.',
      en: 'On a leafy diet.',
    },
    credit: {
      author: 'Dave Lonsdale',
      url: 'https://www.flickr.com/photos/davelonsdale/5668364198',
    },
    memes: [],
  },
  {
    id: 'penguin',
    name: 'Inspektor',
    kind: 'other',
    author: 'farma.pl',
    likes: 82,
    focus: '50% 25%',
    description: {
      pl: 'Przyszedł na kontrolę.',
      en: 'Here for an inspection.',
    },
    credit: {
      author: 'Matthias Liffers',
      url: 'https://www.flickr.com/photos/mpfl/4934880980',
    },
    memes: [],
  },
  {
    id: 'beagle',
    name: 'Kulka',
    kind: 'dog',
    author: 'psia.mama',
    likes: 91,
    focus: '48% 45%',
    description: {
      pl: 'Nie odda. Nie pytaj.',
      en: 'Won’t give it back.',
    },
    credit: {
      author: 'Andy Karmy',
      url: 'https://www.flickr.com/photos/akarmy/5423588107',
    },
    memes: [],
  },
  {
    id: 'loaf',
    name: 'Pani Basia',
    kind: 'cat',
    author: 'kasia.kot',
    likes: 86,
    focus: '82% 45%',
    description: {
      pl: 'Nie wstanie dla byle kogo.',
      en: 'Doesn’t get up for just anyone.',
    },
    credit: {
      author: 'Don DeBold',
      url: 'https://www.flickr.com/photos/ddebold/3440442343',
    },
    memes: [],
  },
]
