import { ref, computed } from 'vue'

// Site is English-only
export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', flag: '🇺🇸', dir: 'ltr', speechCode: 'en-US' }
]

// Translation strings
const translations = {
  en: {
    // Navigation
    nav: {
      home: 'Home',
      research: 'Research',
      publications: 'Publications',
      contact: 'Contact',
      cv: 'CV',
      teaching: 'Teaching',
      awards: 'Awards',
      projects: 'Projects',
      blog: 'Blog',
      books: 'Books'
    },
    // Home page
    home: {
      aboutTitle: 'About Me',
      aboutP1: 'I am a Computer Science Ph.D. student at Western University. My work focuses on creating intelligent privacy-preserving sensing systems.',
      aboutP2: 'Initially I wanted to learn everything, but I realized I am not cool enough, so instead I am exploring these areas: Integrated Sensing and Communication (ISAC), AI, federated learning, differential privacy, and quantum networks.',
      myResume: 'My Resume',
      researchFocus: 'Research Focus',
      learnMore: 'Learn more about my research',
      isac: 'ISAC',
      isacDesc: 'Integrated Sensing and Communication for next-gen wireless systems',
      flDp: 'FL + DP',
      flDpDesc: 'Federated Learning with Differential Privacy guarantees',
      quantum: 'Quantum Networks',
      quantumDesc: 'Quantum Key Distribution (QKD) and Quantum Federated Learning (QFL)',
      githubContributions: 'GitHub Contributions',
      taskTracking: 'Task Tracking'
    },
    // Research page
    research: {
      title: 'Research',
      subtitle: 'Exploring the intersection of wireless sensing and privacy-preserving machine learning',
      keyContributions: 'Key Contributions',
      relatedPubs: 'Related Publications',
      visitThothcraft: 'Visit ThothCraft'
    },
    // Publications page
    publications: {
      title: 'Publications',
      subtitle: 'Academic contributions to the field',
      filterAll: 'All',
      filterJournal: 'Journal',
      filterConference: 'Conference',
      citations: 'citations',
      viewPaper: 'View Paper',
      allYears: 'All Years',
      allVenues: 'All Venues',
      allTopics: 'All Topics',
      hIndex: 'h-index',
      bibtex: 'BibTeX',
      bibtexCitation: 'BibTeX Citation',
      copyClipboard: 'Copy to Clipboard',
      downloadBib: 'Download .bib',
      viewPdf: 'View PDF',
      noResults: 'No publications found matching your filters.'
    },
    // CV page
    cv: {
      title: 'Curriculum Vitae',
      phdStudent: 'Ph.D. Student in Computer Science',
      yearsTeaching: 'Years Teaching',
      publications: 'Publications',
      venues: 'Venues',
      skillsExpertise: 'Skills & Expertise',
      experience: 'Experience',
      education: 'Education',
      recentPubs: 'Recent Publications',
      viewAllPubs: 'View all publications →',
      awardsGrants: 'Awards & Grants',
      teaching: 'Teaching',
      viewTeaching: 'View teaching portfolio →',
      downloadPdf: 'Download PDF',
      copyShortBio: 'Copy Short Bio',
      copyFullBio: 'Copy Full Bio',
      thesis: 'Thesis'
    },
    // Teaching page
    teaching: {
      title: 'Teaching',
      researchMentor: 'Research Mentor',
      volunteer: 'Volunteer',
      instructor: 'Instructor',
      teachingAssistant: 'Teaching Assistant',
      present: 'Present',
      studentFeedback: 'Student Feedback →',
      rating: 'Rating'
    },
    // Awards page
    awards: {
      title: 'Awards & Recognition',
      achievementTimeline: 'Achievement Timeline',
      all: 'All',
      academic: 'Academic',
      certifications: 'Certifications',
      grantsScholarships: 'Grants & Scholarships'
    },
    // Projects page
    projects: {
      title: 'Project Portfolio',
      subtitle: 'A collection of research projects, implementations, and experiments across various domains',
      viewDetails: 'View Details →',
      description: 'Description',
      technologies: 'Technologies',
      viewCode: 'View Code',
      liveDemo: 'Live Demo',
      readPaper: 'Read Paper',
      completed: 'completed',
      inProgress: 'in progress'
    },
    // Contact page
    contact: {
      title: 'Contact',
      subtitle: "Let's connect and explore the possibilities of collaboration",
      email: 'Email',
      location: 'Location',
      social: 'Social',
      sendMessage: 'Send a Message',
      name: 'Name',
      message: 'Message',
      github: 'GitHub',
      googleScholar: 'Google Scholar',
      viewProfile: 'View Profile',
      emailDesc: 'Research collaborations & academic inquiries',
      githubDesc: 'Open source projects & research code',
      scholarDesc: 'Publications & citations',
      subject: 'Subject',
      researchCollab: 'Research Collaboration',
      teachingInquiry: 'Teaching Inquiry',
      other: 'Other',
      sending: 'Sending...',
      successMsg: "Message sent successfully! I'll get back to you soon.",
      errorMsg: 'Something went wrong. Please try again or email me directly.',
      yourName: 'Your name',
      yourEmail: 'your@email.com',
      yourMessage: 'Your message...'
    },
    // Blog page
    blog: {
      title: 'Thoughts',
      featured: 'Featured',
      continueReading: 'Continue reading →',
      readMore: 'Read more →',
      loadMore: 'Load More Posts',
      stayConnected: 'Stay Connected',
      subscribeText: 'Subscribe to receive updates on new research, publications, and insights',
      subscribe: 'Subscribe',
      minRead: 'min read'
    },
    // Books page
    books: {
      title: 'Literary Journey',
      subtitle: 'Books that have shaped my perspective and understanding',
      readingStats: 'Reading Statistics',
      booksRead: 'Books Read',
      favoriteAuthor: 'Favorite Author',
      categories: 'Categories',
      readingPhilosophy: 'Reading Philosophy',
      philosophyText: '"A reader lives a thousand lives before he dies. The man who never reads lives only one." These books have been companions in my intellectual journey, each offering unique perspectives on technology, philosophy, human nature, and the complexities of our world.'
    },
    // Common
    common: {
      viewGithub: 'View GitHub Profile',
      close: 'Close',
      loading: 'Loading...',
      error: 'Error',
      success: 'Success'
    },
    // Chatbot
    chat: {
      welcome: 'Welcome to Thoth',
      subtitle: "Gad's intelligent assistant",
      askAbout: 'Ask about Gad',
      saveMemory: 'Save to memory',
      sendSms: 'Send SMS to Gad',
      placeholder: 'Ask about Gad, save info, or send SMS...',
      publications: 'Publications',
      thothcraft: 'ThothCraft',
      contactBtn: 'Contact'
    }
  }
}

const currentLanguage = ref('en')

export const getCurrentLanguageConfig = () => SUPPORTED_LANGUAGES[0]

// Kept for API compatibility - site is English-only
export const setLanguage = () => {}

// Translation function
export const t = (key) => {
  const keys = key.split('.')
  let value = translations.en

  for (const k of keys) {
    if (value && typeof value === 'object') {
      value = value[k]
    } else {
      return key
    }
  }

  return value || key
}

// Composable hook
export function useI18n() {
  const lang = computed(() => currentLanguage.value)
  const langConfig = computed(() => getCurrentLanguageConfig())
  const isRTL = computed(() => false)

  const translate = (key) => t(key)

  return {
    currentLanguage: lang,
    langConfig,
    isRTL,
    t: translate,
    setLanguage,
    SUPPORTED_LANGUAGES
  }
}

export default useI18n
