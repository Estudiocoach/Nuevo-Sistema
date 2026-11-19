import { addDoc, collection } from 'firebase/firestore';
import { db } from '../services/firebase';

export interface ActivityDetail {
  oldValue?: any;
  newValue?: any;
  [key: string]: any;
}

export const logCalendarActivity = async (
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'STATUS_CHANGE' | 'VALIDATE' | 'ASSOCIATE_CONTENT' | 'ACTION_DONE',
  entityType: 'content' | 'sprint' | 'week' | 'story' | 'campaign' | 'property' | 'user',
  targetId: string,
  targetName: string, // title of content or sprint name
  details: ActivityDetail,
  userId: string,
  userName: string,
  clientId?: string
) => {
  try {
    await addDoc(collection(db, 'activity_logs'), {
      action,
      entityType,
      targetId,
      targetName,
      details,
      userId,
      userName,
      clientId: clientId || null,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error("Failed to log activity", error);
  }
};
