import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterModule } from '@angular/router';

import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { WorkoutService } from '../../../core/services/workout.service';
import { WorkoutResponse, WorkoutStatus } from '../../../core/models/workout.model';
import { IconComponent } from '../../../shared/ui/icon/icon.component';

interface CalendarDay {
  date: Date;
  key: string;
  inMonth: boolean;
  isToday: boolean;
  workouts: WorkoutResponse[];
}

interface AgendaDay {
  key: string;
  date: Date;
  workouts: WorkoutResponse[];
}

@Component({
  selector: 'app-workout-calendar',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterModule, MatButtonModule, MatProgressSpinnerModule, IconComponent],
  templateUrl: './workout-calendar.component.html',
  styleUrls: ['./workout-calendar.component.scss'],
})
export class WorkoutCalendarComponent implements OnInit {
  private readonly workoutService = inject(WorkoutService);

  readonly weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  readonly workouts = signal<WorkoutResponse[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly monthCursor = signal<Date>(this.startOfMonth(new Date()));

  private readonly workoutsByDay = computed(() => {
    const map = new Map<string, WorkoutResponse[]>();
    for (const workout of this.workouts()) {
      const key = this.dateKey(new Date(workout.date));
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(workout);
      } else {
        map.set(key, [workout]);
      }
    }

    for (const bucket of map.values()) {
      bucket.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }

    return map;
  });

  readonly days = computed<CalendarDay[]>(() => {
    const cursor = this.monthCursor();
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const offset = (firstOfMonth.getDay() + 6) % 7;
    const gridStart = new Date(year, month, 1 - offset);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;
    const todayKey = this.dateKey(new Date());
    const byDay = this.workoutsByDay();

    return Array.from({ length: totalCells }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      const key = this.dateKey(date);

      return {
        date,
        key,
        inMonth: date.getMonth() === month,
        isToday: key === todayKey,
        workouts: byDay.get(key) ?? [],
      };
    });
  });

  readonly agendaDays = computed<AgendaDay[]>(() =>
    this.days()
      .filter((day) => day.inMonth && day.workouts.length > 0)
      .map((day) => ({ key: day.key, date: day.date, workouts: day.workouts }))
  );

  readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(this.monthCursor())
  );

  readonly monthWorkoutCount = computed(() =>
    this.days()
      .filter((day) => day.inMonth)
      .reduce((total, day) => total + day.workouts.length, 0)
  );

  ngOnInit(): void {
    this.workoutService.getAllWorkouts(0, 200, 'date,asc').subscribe({
      next: (response) => {
        this.workouts.set(response.data.content ?? []);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }

  prevMonth(): void {
    const cursor = this.monthCursor();
    this.monthCursor.set(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1));
  }

  nextMonth(): void {
    const cursor = this.monthCursor();
    this.monthCursor.set(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1));
  }

  goToday(): void {
    this.monthCursor.set(this.startOfMonth(new Date()));
  }

  statusLabel(status: WorkoutStatus): string {
    switch (status) {
      case 'PLANNED':
        return 'Upcoming';
      case 'IN_PROGRESS':
        return 'In progress';
      case 'COMPLETED':
        return 'Done';
      case 'SKIPPED':
        return 'Skipped';
      default:
        return status;
    }
  }

  statusClass(status: WorkoutStatus): string {
    switch (status) {
      case 'PLANNED':
        return 'status-upcoming';
      case 'IN_PROGRESS':
        return 'status-in-progress';
      case 'COMPLETED':
        return 'status-completed';
      case 'SKIPPED':
        return 'status-skipped';
      default:
        return '';
    }
  }

  private startOfMonth(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  private dateKey(date: Date): string {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
