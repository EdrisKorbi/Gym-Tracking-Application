import { CommonModule } from '@angular/common';
import { Component, HostListener, computed, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterModule } from '@angular/router';
import { finalize } from 'rxjs/operators';

import { MatTabsModule } from '@angular/material/tabs';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { ProgramService } from '../../../core/services/program.service';
import {
  DayOfWeekName,
  ProgramResponse,
  RoutineResponse,
} from '../../../core/models/program.model';
import { IconComponent } from '../../../shared/ui/icon/icon.component';

interface DayOption {
  value: DayOfWeekName;
  short: string;
}

@Component({
  selector: 'app-program-templates',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatTabsModule,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    IconComponent,
  ],
  templateUrl: './program-templates.component.html',
  styleUrls: ['./program-templates.component.scss'],
})
export class ProgramTemplatesComponent implements OnInit {
  private readonly programService = inject(ProgramService);
  private readonly router = inject(Router);

  readonly activeSection = signal<'plans' | 'templates'>('plans');

  // --- My plans state ---
  readonly myPlans = signal<ProgramResponse[]>([]);
  readonly isPlansLoading = signal<boolean>(true);

  // --- Template catalog state ---
  readonly templates = signal<ProgramResponse[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly expandedPlanId = signal<string | null>(null);

  // --- Pagination state (templates) ---
  readonly currentPage = signal<number>(0);
  readonly pageSize = signal<number>(6);
  readonly totalElements = signal<number>(0);
  readonly totalPages = signal<number>(0);

  // --- Copy + schedule flow ---
  readonly cloningTemplateId = signal<string | null>(null);
  readonly scheduleTarget = signal<ProgramResponse | null>(null);
  readonly scheduleDate = signal<string>(this.toDateInputValue(new Date()));
  readonly selectedDays = signal<DayOfWeekName[]>(['MONDAY', 'WEDNESDAY', 'FRIDAY']);
  readonly isGenerating = signal<boolean>(false);

  readonly dayOptions: readonly DayOption[] = [
    { value: 'MONDAY', short: 'Mon' },
    { value: 'TUESDAY', short: 'Tue' },
    { value: 'WEDNESDAY', short: 'Wed' },
    { value: 'THURSDAY', short: 'Thu' },
    { value: 'FRIDAY', short: 'Fri' },
    { value: 'SATURDAY', short: 'Sat' },
    { value: 'SUNDAY', short: 'Sun' },
  ];

  readonly todayValue = this.toDateInputValue(new Date());

  readonly rangeStart = computed(() =>
    this.totalElements() === 0 ? 0 : this.currentPage() * this.pageSize() + 1
  );
  readonly rangeEnd = computed(() =>
    Math.min((this.currentPage() + 1) * this.pageSize(), this.totalElements())
  );

  ngOnInit(): void {
    this.loadMyPlans();
    this.loadTemplates(0);
  }

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.scheduleTarget()) {
      this.closeSchedule();
    }
  }

  setSection(section: 'plans' | 'templates'): void {
    this.activeSection.set(section);
  }

  loadMyPlans(): void {
    this.isPlansLoading.set(true);
    this.programService
      .getAllPrograms(0, 50, 'name,asc')
      .pipe(finalize(() => this.isPlansLoading.set(false)))
      .subscribe({
        next: (response) => this.myPlans.set(response.data.content ?? []),
        error: (error: HttpErrorResponse) => {
          this.errorMessage.set(error.error?.message ?? 'Failed to load your programs.');
        },
      });
  }

  loadTemplates(pageIndex: number): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.programService
      .getTemplates(pageIndex, this.pageSize(), 'name,asc')
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (response) => {
          const page = response.data;

          // An emptied page (e.g. data change) falls back to the previous one.
          if (page.content.length === 0 && pageIndex > 0) {
            this.loadTemplates(pageIndex - 1);
            return;
          }

          this.templates.set(page.content);
          this.currentPage.set(page.number);
          this.totalElements.set(page.totalElements);
          this.totalPages.set(page.totalPages);
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage.set(
            error.error?.message ?? 'Failed to load the program template catalog.'
          );
        },
      });
  }

  toggleDetails(program: ProgramResponse): void {
    this.expandedPlanId.update((current) => (current === program.id ? null : program.id));
  }

  phaseCount(program: ProgramResponse): number {
    return program.phases?.length ?? 0;
  }

  routineCount(program: ProgramResponse): number {
    return (program.phases ?? []).reduce(
      (total, phase) => total + (phase.routines?.length ?? 0),
      0
    );
  }

  exerciseCount(program: ProgramResponse): number {
    return (program.phases ?? []).reduce(
      (total, phase) =>
        total +
        (phase.routines ?? []).reduce(
          (routineTotal, routine) => routineTotal + (routine.routineExercises?.length ?? 0),
          0
        ),
      0
    );
  }

  sortedRoutines(routines: RoutineResponse[] | undefined): RoutineResponse[] {
    return [...(routines ?? [])].sort((a, b) => a.dayNumber - b.dayNumber);
  }

  useTemplate(template: ProgramResponse): void {
    if (this.cloningTemplateId() !== null) return;

    this.cloningTemplateId.set(template.id);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.programService
      .cloneTemplate(template.id)
      .pipe(finalize(() => this.cloningTemplateId.set(null)))
      .subscribe({
        next: (response) => {
          const copied = response.data;
          this.successMessage.set(`"${copied.name}" was copied to your plans.`);
          this.loadMyPlans();
          this.openSchedule(copied);
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage.set(
            error.error?.message ?? 'Failed to copy the selected template.'
          );
        },
      });
  }

  openSchedule(program: ProgramResponse): void {
    this.scheduleTarget.set(program);
    this.scheduleDate.set(this.toDateInputValue(new Date(Date.now() + 86_400_000)));
    this.selectedDays.set(['MONDAY', 'WEDNESDAY', 'FRIDAY']);
  }

  closeSchedule(): void {
    if (this.isGenerating()) return;
    this.scheduleTarget.set(null);
  }

  onScheduleDateInput(value: string): void {
    this.scheduleDate.set(value);
  }

  isDaySelected(day: DayOfWeekName): boolean {
    return this.selectedDays().includes(day);
  }

  toggleDay(day: DayOfWeekName): void {
    this.selectedDays.update((days) => {
      if (days.includes(day)) {
        return days.filter((current) => current !== day);
      }
      return [...days, day];
    });
  }

  get canGenerate(): boolean {
    return (
      !!this.scheduleTarget() &&
      this.scheduleDate().length > 0 &&
      this.selectedDays().length > 0 &&
      !this.isGenerating()
    );
  }

  generateCalendar(): void {
    const target = this.scheduleTarget();
    if (!target || !this.canGenerate) return;

    this.isGenerating.set(true);
    this.errorMessage.set(null);

    this.programService
      .generateWorkouts(target.id, {
        startDate: this.scheduleDate(),
        preferredDays: this.selectedDays(),
      })
      .pipe(finalize(() => this.isGenerating.set(false)))
      .subscribe({
        next: () => {
          this.scheduleTarget.set(null);
          this.successMessage.set(`Workouts were added to your calendar from "${target.name}".`);
          this.router.navigate(['/workouts']);
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage.set(
            error.error?.message ?? 'Scheduling failed. Check the dates and try again.'
          );
        },
      });
  }

  createProgram(): void {
    this.router.navigate(['/programs/builder']);
  }

  goToPage(pageIndex: number): void {
    if (pageIndex >= 0 && pageIndex < this.totalPages()) {
      this.loadTemplates(pageIndex);
    }
  }

  private toDateInputValue(date: Date): string {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
