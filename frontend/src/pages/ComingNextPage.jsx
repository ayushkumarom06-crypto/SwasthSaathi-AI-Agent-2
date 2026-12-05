import React from 'react';
import { Compass, Pill, HeartPulse, Brain, Database } from 'lucide-react';
import { EmptyState } from '../components/ui/Primitives.jsx';

const META = {
  care: {
    icon: Compass,
    title: 'Care Navigator & Health Schemes',
    description: 'Doctor/facility matching, nearby-care checklist, and 15+ public health schemes are coming in Step 4.',
  },
  medicines: {
    icon: Pill,
    title: 'Medicine Tracker & Reminders',
    description: 'Daily medicine schedules, adherence ring, and caregiver view are coming in Step 4.',
  },
  'first-aid': {
    icon: HeartPulse,
    title: 'First-Aid Guide',
    description: 'Voice-first step-by-step urgent care basics with emergency triggers are coming in Step 4.',
  },
  'my-data': {
    icon: Database,
    title: 'My Data & Privacy Vault',
    description: 'View/edit health notes, audit log, and Delete All My Data controls are coming in Step 4.',
  },
  'brain-boost': {
    icon: Brain,
    title: 'Brain Boost & Leaderboard',
    description: 'Daily 5-question science & health-literacy challenge and opt-in leaderboard are coming in Step 6.',
  },
};

export function ComingNextPage({ tabId, onGoAsk }) {
  const item = META[tabId] || META.care;
  return (
    <div className="py-8">
      <EmptyState
        icon={item.icon}
        title={item.title}
        description={item.description}
        actionLabel="Use Ask SwasthSaathi Now"
        onAction={onGoAsk}
      />
    </div>
  );
}
