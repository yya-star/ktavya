// המדריך: פקודה לכל נושא, כדי שאפשר יהיה למצוא הסבר גם בחיפוש (F2)
import { services } from '../ctx/services.js'
import { TOPICS } from '../ui/dialogs/guide-topics.js'
import { def } from './registry.js'

const open = id => services.ui.guide(id)
def('guide_pro', 'מדריך למתקדמים', 'עזרה', () => open(TOPICS.find(t => t.level === 'pro').id), {
  icon: '?',
  desc: 'סוגי הערות, עימוד הספר, סגנונות, מפתח, הכנה לדפוס וגרסאות'
})
def('guide_keys', 'קיצורי מקלדת', 'עזרה', () => open('keys'), { icon: '⌨', desc: 'כל הקיצורים, עם חיפוש' })
for (const topic of TOPICS.slice(1))
  def('guide_' + topic.id, 'מדריך: ' + topic.name, 'עזרה', () => open(topic.id), {
    icon: '?',
    short: topic.name,
    desc: topic.about
  })
