import type { Dependency, Entity, Scenario } from '../scenarios.ts'

export type Category = 'Education' | 'Healthcare' | 'Public service' | 'Industry' | 'Infrastructure'
export type Organization = { id: string; name: string; category: Category; lat: number; lon: number; district: string; source?: string; fictional?: boolean; locationPrecision?: 'public' }
export type RecordKind = 'Department' | 'Employee' | 'Responsibility' | 'Task' | 'Asset' | 'Resource' | 'Supplier' | 'Workflow'
export type ModelRecord = { id: string; org: string; kind: RecordKind; name: string; parent?: string; skills?: string; designation?: string; backup?: string; alternative?: string; available?: boolean; documented?: boolean; criticality?: number }
export type ModelEdge = Dependency & { type: string }
export type Model = { organizations: Organization[]; records: ModelRecord[]; edges: ModelEdge[] }
export const categories: Category[] = ['Education', 'Healthcare', 'Public service', 'Industry', 'Infrastructure']
export const kinds: RecordKind[] = ['Department', 'Employee', 'Responsibility', 'Task', 'Asset', 'Resource', 'Supplier', 'Workflow']

const schools = 'https://ef.kp.gov.pk/approved-institutes'
const hospitals = 'https://peshawarhcmb.gov.pk/case_files/2023/2023_03_07/230307120812pm2510.pdf'
function site(id: string, name: string, category: Category, lat: number, lon: number, district: string, source?: string, fictional = false, locationPrecision?: 'public'): Organization {
  return { id, name, category, lat, lon, district, source, fictional, locationPrecision }
}
export const institutions = [
  site('uet', 'University of Engineering and Technology, Peshawar', 'Education', 34.0031125, 71.485640625, 'University Campus', 'https://www.uetpeshawar.edu.pk/contact-us/', false, 'public'),
  site('uop', 'University of Peshawar', 'Education', 34.005, 71.488, 'University Campus', schools),
  site('aup', 'The University of Agriculture, Peshawar', 'Education', 34.015, 71.479, 'University Campus', 'https://www.aup.edu.pk/'),
  site('fast', 'FAST-NUCES, Peshawar Campus', 'Education', 34.011, 71.445, 'Industrial Estate vicinity', 'https://www.hec.gov.pk/english/universities/Pages/DAIs/HEC-recognized-Campuses.aspx'),
  site('numl', 'NUML, Peshawar Campus', 'Education', 34.005, 71.467, 'Canal Town', 'https://numl.edu.pk/peshawar/campus/contacts'),
  site('icp', 'Islamia College Peshawar', 'Education', 34.003, 71.477, 'University Campus', 'https://www.icp.edu.pk/'),
  site('kmu', 'Khyber Medical University', 'Education', 33.992, 71.447, 'Hayatabad', schools),
  site('ims', 'Institute of Management Sciences', 'Education', 33.974, 71.440, 'Hayatabad', schools),
  site('cecos', 'CECOS University', 'Education', 33.965, 71.443, 'Hayatabad Phase 6', 'https://herakp.gov.pk/institutions/universities'),
  site('sarhad', 'Sarhad University of Science and Information Technology', 'Education', 33.974, 71.498, 'Ring Road vicinity', schools),
  site('lrh', 'Lady Reading Hospital', 'Healthcare', 34.010, 71.571, 'Bala Hisar vicinity', 'https://hcc.kp.gov.pk/licensed-hces/page/21/?dir=asc&sort=district'),
  site('hmc', 'Hayatabad Medical Complex', 'Healthcare', 33.986, 71.440, 'Hayatabad', hospitals),
  site('kth', 'Khyber Teaching Hospital', 'Healthcare', 34.000, 71.491, 'University Road', hospitals),
  site('pic', 'Peshawar Institute of Cardiology', 'Healthcare', 33.993, 71.438, 'Hayatabad', hospitals),
  site('nwgh', 'Northwest General Hospital', 'Healthcare', 33.9940125, 71.435890625, 'Hayatabad Phase 5', 'https://www.nwgh.pk/contact-us/', false, 'public'),
  site('rmi', 'Rehman Medical Institute', 'Healthcare', 33.992, 71.446, 'Hayatabad Phase 5', hospitals),
  site('pdma', 'Provincial Disaster Management Authority, KP', 'Public service', 34.006, 71.551, 'Central Peshawar', 'https://pdma.gov.pk/'),
  site('rescue', 'Rescue 1122', 'Public service', 34.023, 71.570, 'Peshawar service area', 'https://rescue1122.gkp.pk/'),
  site('district', 'District Administration Peshawar', 'Public service', 34.008, 71.564, 'Central Peshawar'),
  site('pda', 'Peshawar Development Authority', 'Public service', 33.986, 71.456, 'Hayatabad', 'https://pda.gkp.pk/'),
  site('wssp', 'Water and Sanitation Services Peshawar', 'Infrastructure', 34.003, 71.524, 'Peshawar service area', 'https://wssp.gkp.pk/'),
  site('power', 'PESCO public electricity service area', 'Infrastructure', 34.016, 71.525, 'Peshawar service area', 'https://pesco.com.pk/'),
  site('brt', 'TransPeshawar and BRT services', 'Infrastructure', 34.006, 71.514, 'University Road corridor', 'https://transpeshawar.pk/'),
  site('traffic', 'Peshawar Traffic Police', 'Public service', 34.010, 71.549, 'Central Peshawar'),
  site('municipal', 'Municipal services model', 'Public service', 33.996, 71.558, 'Illustrative service area', undefined, true),
  site('telecom', 'Regional communications model', 'Infrastructure', 34.028, 71.507, 'Illustrative service area', undefined, true),
  site('industrial', 'Hayatabad Industrial Estate', 'Industry', 34.001, 71.427, 'Hayatabad industrial area'),
  site('logistics', 'Frontier Logistics Cooperative', 'Industry', 33.982, 71.464, 'Illustrative logistics area', undefined, true),
  site('software', 'Khyber Software Works', 'Industry', 34.011, 71.465, 'Illustrative business area', undefined, true),
  site('food', 'Valley Food Distribution', 'Industry', 33.978, 71.547, 'Illustrative wholesale area', undefined, true),
]

const departments: Record<Category, string[]> = {
  Education: ['Administration, Admissions and Finance', 'Academic and Research Operations', 'Examination and Student Services'],
  Healthcare: ['Emergency and Critical Care', 'Diagnostics and Clinical Operations', 'Clinical Logistics and Supplies'],
  'Public service': ['Coordination', 'Field Operations', 'Resource Support'],
  Industry: ['Management and Procurement', 'Production and Inventory', 'Distribution and Logistics'],
  Infrastructure: ['Service Operations', 'Maintenance and Restoration', 'Continuity and Coordination'],
}
const activities: Record<Category, string[][]> = {
  Education: [['Admissions processing', 'Finance approvals', 'Campus security'], ['Faculty coordination', 'Research lab access', 'Academic projects'], ['Examination scheduling', 'Student records', 'Campus transport']],
  Healthcare: [['Emergency intake', 'Intensive care coordination', 'Ambulance dispatch'], ['Operating theatre scheduling', 'Laboratory diagnostics', 'Patient management'], ['Pharmacy supply', 'Oxygen distribution', 'Blood bank coordination']],
  'Public service': [['Public alerts', 'Incident intake', 'Agency liaison'], ['Field dispatch', 'Route coordination', 'Service delivery'], ['Resource inventory', 'Communications support', 'Continuity review']],
  Industry: [['Supplier approval', 'Production planning', 'Inventory checks'], ['Machinery operation', 'Quality control', 'Production continuity'], ['Warehouse handling', 'Transport dispatch', 'Customer distribution']],
  Infrastructure: [['Service monitoring', 'Demand coordination', 'Service continuity'], ['Maintenance dispatch', 'Service restoration', 'Equipment checks'], ['Continuity planning', 'Backup coordination', 'Public communication']],
}
const assets: Record<Category, string[]> = {
  Education: ['Campus IT service', 'Research laboratory equipment', 'Emergency response kit', 'Campus transport capacity'],
  Healthcare: ['Backup generator capacity', 'Medical equipment', 'Ambulance capacity', 'Medical supplies'],
  'Public service': ['Dispatch equipment', 'Field transport capacity', 'Emergency supplies', 'Communications kit'],
  Industry: ['Backup power capacity', 'Production machinery', 'Warehouse inventory', 'Alternative supply capacity'],
  Infrastructure: ['Restoration equipment', 'Service vehicle capacity', 'Reserve materials', 'Communications equipment'],
}
const first = ['Maya', 'Amir', 'Sana', 'Naveed', 'Hira', 'Saad', 'Noor', 'Sami', 'Areeba', 'Irfan', 'Mariam', 'Tariq', 'Anam', 'Bilal', 'Mehwish', 'Faraz', 'Iqra', 'Hamza', 'Nadia', 'Rayan']
const last = ['Rahman', 'Khan', 'Gul', 'Shah', 'Afridi', 'Yousaf', 'Ali', 'Bano', 'Saeed', 'Zaman']
export const cityEntity: Entity = { id: 'peshawar-city', name: 'Peshawar modeled city services', kind: 'City', weight: 8 }
export const hazardEntities: Entity[] = [
  { id: 'rainfall', name: 'Heavy rainfall scenario', kind: 'Hazard', weight: 0 },
  { id: 'quake', name: 'Hypothetical earthquake', kind: 'Hazard', weight: 0 },
  { id: 'heat', name: 'Heatwave scenario', kind: 'Hazard', weight: 0 },
  { id: 'flood', name: 'Flood scenario', kind: 'Hazard', weight: 0 },
]

export function seedModel(seed = 7041): Model {
  let state = seed >>> 0
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 2 ** 32 }
  const records: ModelRecord[] = []
  const edges: ModelEdge[] = []
  const edge = (from: string, to: string, type: string, strength = .55 + random() * .3, backup = 0) => edges.push({ from, to, type, strength, backup })
  for (const [index, org] of institutions.entries()) {
    departments[org.category].forEach((name, group) => {
      const dept = org.id + '-d' + group
      const lead = dept + '-p0', backup = dept + '-p1'
      records.push({ id: dept, org: org.id, kind: 'Department', name })
      const work = activities[org.category][group]
      const role = org.id === 'uet' && group === 2 ? 'Academic examinations coordinator' : work[0] + ' coordinator'
      for (const staff of [0, 1]) {
        const personIndex = index * 6 + group * 2 + staff
        records.push({ id: staff ? backup : lead, org: org.id, parent: dept, kind: 'Employee', name: first[personIndex % first.length] + ' ' + last[Math.floor(personIndex / first.length)], designation: staff ? 'Continuity deputy' : role, skills: staff ? work.slice(0, 2).join(', ') : work.join(', '), backup: staff ? undefined : backup, available: true, documented: group !== 2, criticality: staff ? 2 : 4 })
      }
      work.forEach((label, number) => {
        const task = dept + '-t' + number
        records.push({ id: task, org: org.id, parent: dept, kind: number === 0 ? 'Responsibility' : 'Task', name: label, criticality: number === 0 ? 4 : 2 })
        edge(number === 2 ? backup : lead, task, 'Staffing', number === 0 ? .95 : .76, number === 0 ? 0 : .2)
        if (number === 0) edge(task, dept, 'Workflow', .91)
      })
      records.push({ id: dept + '-w', org: org.id, parent: dept, kind: 'Workflow', name: role + ' workflow' })
      edge(dept + '-t0', dept + '-w', 'Workflow', .9)
      edge(dept, org.id, 'Department continuity', .84, .1)
      edge(org.id, dept, 'Operating environment', .62, .15)
      edge(dept, dept + '-t2', 'Work interruption', .7, .1)
    })
    assets[org.category].forEach((name, index) => {
      const id = org.id + '-a' + index
      records.push({ id, org: org.id, name, kind: index < 2 ? 'Asset' : 'Resource', criticality: 3 })
      edge(id, org.id + '-d' + index % 3, 'Resource availability', .6, .15)
      if (index >= 2) edge(org.id + '-d' + index % 3, id, 'Resource access', .58, .2)
    })
    if (org.category === 'Healthcare' || org.category === 'Industry') {
      const id = org.id + '-supplier'
      records.push({ id, org: org.id, name: 'Illustrative backup supply partner', kind: 'Supplier' })
      edge(id, org.id + '-d2', 'Supply', .87)
    }
    if (org.id !== 'power') edge('power', org.id, 'Electricity', org.category === 'Healthcare' ? .92 : .78, .1)
    if (org.id !== 'telecom') edge('telecom', org.id, 'Communications', .66, .1)
    if (org.id !== 'brt' && org.category !== 'Infrastructure') edge('brt', org.id, 'Transport access', .54)
    if (org.category !== 'Public service') edge(org.id, cityEntity.id, 'City service', .48)
  }
  edge('rainfall', 'brt', 'Weather exposure', .82)
  edge('flood', 'brt', 'Weather exposure', .9)
  edge('flood', 'wssp', 'Weather exposure', .77)
  edge('quake', 'power', 'Scenario exposure', .83)
  edge('heat', 'power', 'Scenario exposure', .65)
  edge('heat', 'wssp', 'Scenario exposure', .62)
  edge('lrh-d0', 'rescue', 'Ambulance diversion', .75)
  edge('lrh-d0', 'hmc', 'Demand redistribution', .72, .15)
  edge('lrh-d0', 'kth', 'Demand redistribution', .79, .15)
  edge('logistics', 'industrial-d2', 'Supply distribution', .83)
  edge('rescue', 'pdma', 'Response coordination', .56)
  edge('wssp', 'lrh-d2', 'Water availability', .48, .2)
  edge('wssp', 'hmc-d2', 'Water availability', .48, .2)
  edge('uet-d2-t0', 'uet-d1-w', 'Academic coordination', .72, .12)
  return { organizations: institutions, records, edges }
}

export function toScenario(model: Model, initial: string): Scenario {
  return {
    id: 'city-model', title: 'Peshawar modeled network', level: 'City', location: 'Peshawar', coordinates: [71.52, 34.02], summary: 'Synthetic operational model',
    initial, measure: { from: '', to: '', capacity: 0, name: '', reason: '' },
    entities: [
      cityEntity, ...hazardEntities,
      ...model.organizations.map(org => ({ id: org.id, name: org.name, kind: 'Organization', weight: org.category === 'Healthcare' ? 6 : 4 })),
      ...model.records.map(record => ({ id: record.id, name: record.name, kind: record.kind, weight: record.criticality ?? 2 })),
    ],
    dependencies: model.edges,
  }
}

export const guided = [
  ['UET personnel unavailability', 'uet-d2-p0'],
  ['LRH emergency interruption', 'lrh-d0'],
  ['City electricity disruption', 'power'],
  ['Heavy rainfall and transportation', 'rainfall'],
  ['Industrial supplier interruption', 'industrial-supplier'],
  ['Water service interruption', 'wssp'],
  ['Internet outage', 'telecom'],
  ['University closure', 'uet'],
  ['Hospital diagnostics interruption', 'hmc-d1'],
  ['Warehouse supply interruption', 'food-supplier'],
  ['Transport disruption', 'brt'],
  ['Earthquake scenario', 'quake'],
  ['Flood scenario', 'flood'],
  ['Heatwave scenario', 'heat'],
  ['Medical supplies interruption', 'kth-a3'],
  ['Emergency dispatch interruption', 'rescue-d1'],
  ['Manufacturing machinery interruption', 'industrial-a1'],
  ['Academic research operations interruption', 'uet-d1'],
] as const


