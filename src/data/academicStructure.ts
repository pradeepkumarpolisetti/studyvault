import type {
  AcademicYear,
  BranchName,
  ResourceCategory,
  SemesterName,
} from '../types/academic.ts';

export interface CollegeOption {
  id: string;
  name: string;
  shortName: string;
  location: string;
  isDemo: boolean;
}

export interface BranchConfig {
  name: BranchName;
  shortLabel: string;
  specializations: string[];
  subjects: string[];
}

export const DEMO_COLLEGES: CollegeOption[] = [
  {
    id: 'nit-demo',
    name: 'National Institute of Engineering & Technology (Demo Campus)',
    shortName: 'NIET (Demo)',
    location: 'Demo Academic Structure',
    isDemo: true,
  },
  {
    id: 'apex-demo',
    name: 'Apex College of Computing & Sciences (Demo Campus)',
    shortName: 'Apex Tech (Demo)',
    location: 'Demo Academic Structure',
    isDemo: true,
  },
  {
    id: 'metro-demo',
    name: 'Metropolitan Polytechnic & Engineering Institute (Demo Campus)',
    shortName: 'Metro Institute (Demo)',
    location: 'Demo Academic Structure',
    isDemo: true,
  },
];

export const BRANCH_LIST: BranchName[] = [
  'CSE',
  'CSE (AI & ML)',
  'CSE (AI & DS)',
  'Information Technology',
  'ECE',
  'EEE',
  'Mechanical Engineering',
  'Civil Engineering',
];

export const BRANCH_CONFIGS: Record<BranchName, BranchConfig> = {
  CSE: {
    name: 'CSE',
    shortLabel: 'Computer Science & Engineering',
    specializations: [
      'Core CSE',
      'Systems & Networks',
      'Cybersecurity',
      'Software Engineering',
    ],
    subjects: [
      'Data Structures & Algorithms',
      'Operating Systems',
      'Database Management Systems',
      'Computer Organization & Architecture',
      'Theory of Computation',
      'Compiler Design',
    ],
  },
  'CSE (AI & ML)': {
    name: 'CSE (AI & ML)',
    shortLabel: 'Computer Science (AI & Machine Learning)',
    specializations: [
      'General AI & ML',
      'Machine Learning Systems',
      'Computer Vision & NLP',
    ],
    subjects: [
      'Machine Learning Foundations',
      'Deep Learning & Neural Networks',
      'Natural Language Processing',
      'Reinforcement Learning',
      'Linear Algebra for ML',
    ],
  },
  'CSE (AI & DS)': {
    name: 'CSE (AI & DS)',
    shortLabel: 'Computer Science (AI & Data Science)',
    specializations: [
      'General AI & DS',
      'Data Engineering',
      'Statistical Modeling & Analytics',
    ],
    subjects: [
      'Probability & Statistical Inference',
      'Data Warehousing & Dimensional Modeling',
      'Big Data Systems',
      'Applied Predictive Analytics',
      'Data Visualization & Storytelling',
    ],
  },
  'Information Technology': {
    name: 'Information Technology',
    shortLabel: 'Information Technology',
    specializations: [
      'Core IT',
      'Cloud & Distributed Computing',
      'Web & Enterprise Systems',
    ],
    subjects: [
      'Computer Networks',
      'Web Engineering',
      'Information Security',
      'Cloud Computing Architecture',
      'Software Testing & QA',
    ],
  },
  ECE: {
    name: 'ECE',
    shortLabel: 'Electronics & Communication Engineering',
    specializations: [
      'Core ECE',
      'VLSI & Embedded Systems',
      'Signal Processing & Communications',
    ],
    subjects: [
      'Signals & Systems',
      'Digital Signal Processing',
      'Analog Electronic Circuits',
      'VLSI Design',
      'Communication Systems',
    ],
  },
  EEE: {
    name: 'EEE',
    shortLabel: 'Electrical & Electronics Engineering',
    specializations: [
      'Core EEE',
      'Power Systems & Drives',
      'Control & Instrumentation',
    ],
    subjects: [
      'Power Electronics',
      'Electrical Machines',
      'Control Systems',
      'Power System Analysis',
      'Network Theory',
    ],
  },
  'Mechanical Engineering': {
    name: 'Mechanical Engineering',
    shortLabel: 'Mechanical Engineering',
    specializations: [
      'Core Mechanical',
      'Thermal & Fluids',
      'Robotics & Mechatronics',
    ],
    subjects: [
      'Engineering Thermodynamics',
      'Fluid Mechanics',
      'Strength of Materials',
      'Theory of Machines',
      'Heat & Mass Transfer',
    ],
  },
  'Civil Engineering': {
    name: 'Civil Engineering',
    shortLabel: 'Civil Engineering',
    specializations: [
      'Core Civil',
      'Structural Engineering',
      'Geotechnical & Transportation',
    ],
    subjects: [
      'Structural Analysis',
      'Geotechnical Engineering',
      'Fluid Mechanics & Hydraulics',
      'Reinforced Concrete Design',
      'Transportation Engineering',
    ],
  },
};

export const ACADEMIC_YEARS: AcademicYear[] = [
  'Year 1',
  'Year 2',
  'Year 3',
  'Year 4',
];

export const SEMESTERS_BY_YEAR: Record<AcademicYear, SemesterName[]> = {
  'Year 1': ['Semester 1', 'Semester 2'],
  'Year 2': ['Semester 3', 'Semester 4'],
  'Year 3': ['Semester 5', 'Semester 6'],
  'Year 4': ['Semester 7', 'Semester 8'],
};

export const ALL_SEMESTERS: SemesterName[] = [
  'Semester 1',
  'Semester 2',
  'Semester 3',
  'Semester 4',
  'Semester 5',
  'Semester 6',
  'Semester 7',
  'Semester 8',
];

export interface CategoryDescriptor {
  name: ResourceCategory;
  shortLabel: string;
  description: string;
}

export const RESOURCE_CATEGORIES: CategoryDescriptor[] = [
  {
    name: 'Class Notes',
    shortLabel: 'Class Notes',
    description:
      'Clean lecture summaries, derivations, and topic breakdowns shared by students.',
  },
  {
    name: 'Solved Questions & Solutions',
    shortLabel: 'Solved Questions',
    description:
      'Step-by-step worked numerical problems, proofs, and annotated code walkthroughs.',
  },
  {
    name: 'Previous-Year Question Papers (PYQs)',
    shortLabel: 'PYQs',
    description:
      'Structured exam pattern papers and practice sets for semester preparation.',
  },
  {
    name: 'Study Guides',
    shortLabel: 'Study Guides',
    description:
      'Condensed formula sheets, concept checklists, and last-week revision packets.',
  },
  {
    name: 'Assignments',
    shortLabel: 'Assignments',
    description:
      'Problem sets, lab write-ups, and structured tutorial submissions for reference.',
  },
];

export const MAX_PDF_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB limit
