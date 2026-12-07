import React from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { toast } from 'sonner';
import { CalendarContent, CalendarSprint, ContentComment, User } from '../types';

interface CampaignDndProviderProps {
  sprints: CalendarSprint[];
  isDirector: boolean;
  currentUser: User;
  onSyncCampaignSprints: (nextSprints: CalendarSprint[]) => void;
  onActiveDragChange?: (dragId: string | null) => void;
  children: React.ReactNode;
}

export const CampaignDndProvider: React.FC<CampaignDndProviderProps> = ({
  sprints,
  isDirector,
  currentUser,
  onSyncCampaignSprints,
  onActiveDragChange,
  children,
}) => {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    onActiveDragChange?.(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    onActiveDragChange?.(null);

    if (!over) return;

    const contentId = active.id as string;
    const overId = over.id as string;

    if (!isDirector && currentUser.role !== 'cm') {
      toast.info('Solo el Administrador, Director y Community Manager pueden reorganizar contenidos.');
      return;
    }

    let sourceContent: CalendarContent | null = null;
    let sourceSprintId = '';
    let sourceWeekNum = 0;

    sprints.forEach((s) => {
      s.weeks.forEach((w) => {
        const found = w.contents.find((c) => c.id === contentId);
        if (found) {
          sourceContent = found;
          sourceSprintId = s.id;
          sourceWeekNum = w.weekNumber;
        }
      });
    });

    if (!sourceContent) return;

    let targetWeekNum = 0;
    let targetSprintId = '';

    if (overId.startsWith('week-')) {
      const parts = overId.split('-');
      targetSprintId = parts[1];
      targetWeekNum = parseInt(parts[2], 10);
    } else {
      sprints.forEach((s) => {
        s.weeks.forEach((w) => {
          if (w.contents.some((c) => c.id === overId)) {
            targetSprintId = s.id;
            targetWeekNum = w.weekNumber;
          }
        });
      });
    }

    if (!targetWeekNum || !targetSprintId) return;

    const nextSprints = sprints.map((s) => {
      const newWeeks = s.weeks.map((w) => {
        if (
          s.id === sourceSprintId &&
          w.weekNumber === sourceWeekNum &&
          s.id === targetSprintId &&
          w.weekNumber === targetWeekNum
        ) {
          const oldIndex = w.contents.findIndex((c) => c.id === contentId);
          const newIndex = w.contents.findIndex((c) => c.id === overId);
          if (newIndex !== -1 && oldIndex !== newIndex) {
            return { ...w, contents: arrayMove(w.contents, oldIndex, newIndex) };
          }
          return w;
        }

        if (s.id === sourceSprintId && w.weekNumber === sourceWeekNum) {
          return { ...w, contents: w.contents.filter((c) => c.id !== contentId) };
        }

        if (s.id === targetSprintId && w.weekNumber === targetWeekNum) {
          const moveComment: ContentComment = {
            id: Math.random().toString(36).substr(2, 9),
            author: currentUser.name,
            text: `📍 Tarjeta movida de la Semana ${sourceWeekNum} a la Semana ${targetWeekNum}`,
            timestamp: new Date().toISOString(),
            role: currentUser.role,
          };
          const updatedContent: CalendarContent = {
            ...sourceContent!,
            feedbackHistory: [...(sourceContent!.feedbackHistory || []), moveComment],
          };

          const overIndex = w.contents.findIndex((c) => c.id === overId);
          if (overIndex !== -1) {
            const newContents = [...w.contents];
            newContents.splice(overIndex, 0, updatedContent);
            return { ...w, contents: newContents };
          }

          return { ...w, contents: [...w.contents, updatedContent] };
        }
        return w;
      });
      return { ...s, weeks: newWeeks };
    });

    onSyncCampaignSprints(nextSprints);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      {children}
    </DndContext>
  );
};
