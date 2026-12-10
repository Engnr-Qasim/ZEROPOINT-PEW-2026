export type Entity = { id: string; name: string; kind: string; weight: number }
export type Dependency = { from: string; to: string; strength: number; backup?: number }
export type Scenario = {
  id: string; title: string; location: string; level: string; summary: string
  coordinates: [number, number]; entities: Entity[]; dependencies: Dependency[]
  initial: string; measure: { from: string; to: string; capacity: number; name: string; reason: string }
}
const entity = (id: string, name: string, kind: string, weight: number): Entity => ({ id, name, kind, weight })
const edge = (from: string, to: string, strength: number, backup?: number): Dependency => ({ from, to, strength, backup })

export const scenarios: Scenario[] = [
  {
    id: 'university', title: 'University Dependency Crisis', location: 'Illustrative university', level: 'Human', coordinates: [-1.9, 52.5],
    summary: 'A fictional academic coordinator becomes unavailable ahead of an examination window.',
    entities: [entity('coordinator', 'Maya Rahman', 'Coordinator', 1), entity('schedule', 'Exam scheduling', 'Responsibility', 4), entity('roster', 'Invigilator roster', 'Task', 3), entity('briefing', 'Student communications', 'Service', 4), entity('exams', 'Exam operations', 'Service', 5), entity('backup', 'Amir Khan', 'Backup coordinator', 1)],
    dependencies: [edge('coordinator', 'schedule', .88), edge('coordinator', 'roster', .71), edge('schedule', 'briefing', .77), edge('roster', 'exams', .65), edge('schedule', 'exams', .8)],
    initial: 'coordinator', measure: { from: 'coordinator', to: 'schedule', capacity: .72, name: 'Assign Amir to exam scheduling', reason: 'Cross-training Amir provides a backup for exam scheduling and reduces disruption to downstream services.' },
  },
  {
    id: 'peshawar', title: 'Peshawar Infrastructure Crisis', location: 'Peshawar, Pakistan', level: 'City', coordinates: [71.52, 34.02],
    summary: 'A hypothetical earthquake interrupts a fictional power service. Explore how service interruptions spread in the illustrative city model.',
    entities: [entity('power', 'Power service', 'Infrastructure', 5), entity('water', 'Water pumping', 'Utility', 5), entity('hospital', 'Community hospital', 'Health', 5), entity('comms', 'Emergency communications', 'Service', 4), entity('shelter', 'Shelter coordination', 'Service', 3), entity('generator', 'Reserve generation', 'Resource', 2)],
    dependencies: [edge('power', 'water', .84), edge('power', 'hospital', .82, .1), edge('power', 'comms', .61), edge('comms', 'shelter', .72), edge('water', 'hospital', .64)],
    initial: 'power', measure: { from: 'power', to: 'hospital', capacity: .65, name: 'Allocate reserve generation', reason: 'Reserve generation keeps part of the hospital load supplied during a power interruption.' },
  },
  {
    id: 'hospital', title: 'Hospital Continuity Crisis', location: 'Illustrative hospital', level: 'Organization', coordinates: [103.8, 1.35],
    summary: 'A fictional hospital loses its diagnostics service. Model overflow capacity at a partner clinic.',
    entities: [entity('lab', 'Diagnostics service', 'Clinical service', 5), entity('triage', 'Emergency triage', 'Clinical service', 5), entity('surgery', 'Elective surgery', 'Clinical service', 4), entity('beds', 'Bed coordination', 'Operations', 3), entity('discharge', 'Patient discharge', 'Clinical service', 3), entity('clinic', 'Partner clinic', 'Reserve capacity', 2)],
    dependencies: [edge('lab', 'triage', .79, .12), edge('lab', 'surgery', .86), edge('triage', 'beds', .75), edge('beds', 'discharge', .66)],
    initial: 'lab', measure: { from: 'lab', to: 'triage', capacity: .72, name: 'Route urgent testing to partner clinic', reason: 'Overflow testing restores part of the diagnostic capacity needed for emergency triage.' },
  },
]
