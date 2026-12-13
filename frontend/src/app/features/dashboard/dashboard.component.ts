// ==========================================================================
// BLOCK 1: Imports & Component Decorator
// ==========================================================================
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs/operators';

// Services
import { AuthService } from '../../core/services/auth.service';
import { UserService } from '../../core/services/user.service';
import { WorkoutService } from '../../core/services/workout.service';

// Models
import { User } from '../../core/models/user.model';
import { WorkoutResponse } from '../../core/models/workout.model';

// UI Components
import { NeuButtonComponent } from '../../shared/ui/neu-button/neu-button.component';
import { NeuSegmentedComponent } from '../../shared/ui/neu-segmented/neu-segmented.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';

export type SideDockSection = 'grid' | 'workouts' | 'programs' | 'nutrition' | 'analytics' | 'community';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    NeuButtonComponent,
    NeuSegmentedComponent,
    IconComponent
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent implements OnInit {
  private authService = inject(AuthService);
  private userService = inject(UserService);
  private workoutService = inject(WorkoutService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  // ==========================================================================
  // BLOCK 2: Core State & Reactive Badge Signals
  // ==========================================================================
  currentUser = signal<User | null>(null);
  isLoading = signal<boolean>(true);
  isDarkMode = signal<boolean>(false);

  // Real data badge signals (0 = hidden)
  unreadNotificationsCount = signal<number>(0);
  workoutAttentionBadge = signal<number>(0);
  programsBadge = signal<number>(0);

  // Navigation Signals
  topTabs = ['Overview', 'Workouts', 'Nutrition'];
  selectedTopTab = signal<string>('Overview');
  rangeOptions = ['30 days', '90 days', 'This year'];
  selectedRange = signal<string>('30 days');
  activeSideIcon = signal<SideDockSection>('grid');

  // ==========================================================================
  // BLOCK 3: Initialization & Automatic URL-to-Sidebar Sync
  // ==========================================================================
  ngOnInit(): void {
    this.loadFreshProfile();
    this.refreshBadgeCounts();
    this.syncNavigationFromUrl(this.router.url);

    // Keep sidebar & top segmented tabs synced whenever route changes
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(event => {
        this.syncNavigationFromUrl(event.urlAfterRedirects);
      });

    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      this.isDarkMode.set(true);
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }

  private syncNavigationFromUrl(url: string): void {
    if (url.includes('/workouts')) {
      this.activeSideIcon.set('workouts');
      this.selectedTopTab.set('Workouts');
    } else if (url.includes('/programs')) {
      this.activeSideIcon.set('programs');
      this.selectedTopTab.set('Workouts');
    } else if (url.includes('/nutrition')) {
      this.activeSideIcon.set('nutrition');
      this.selectedTopTab.set('Nutrition');
    } else {
      this.activeSideIcon.set('grid');
      this.selectedTopTab.set('Overview');
    }
  }

  // ==========================================================================
  // BLOCK 4: Reactive Sidebar & Top Tab Navigation Handlers
  // ==========================================================================
  onSideDockClick(section: SideDockSection): void {
    this.activeSideIcon.set(section);

    switch (section) {
      case 'grid':
      case 'analytics':
        this.selectedTopTab.set('Overview');
        this.router.navigate(['/overview']);
        break;
      case 'workouts':
        this.selectedTopTab.set('Workouts');
        this.router.navigate(['/workouts']);
        break;
      case 'programs':
        this.selectedTopTab.set('Workouts');
        this.router.navigate(['/programs/templates']);
        break;
      case 'nutrition':
        this.selectedTopTab.set('Nutrition');
        break;
      case 'community':
        break;
    }
  }

  onTopTabChange(tab: string): void {
    this.selectedTopTab.set(tab);
    if (tab === 'Workouts') {
      this.activeSideIcon.set('workouts');
      this.router.navigate(['/workouts']);
    } else if (tab === 'Overview') {
      this.activeSideIcon.set('grid');
      this.router.navigate(['/overview']);
    } else if (tab === 'Nutrition') {
      this.activeSideIcon.set('nutrition');
    }
  }

  goToNewWorkout(): void {
    this.activeSideIcon.set('workouts');
    this.selectedTopTab.set('Workouts');
    this.router.navigate(['/workouts']);
  }

  goToAdmin(): void {
    this.router.navigate(['/admin']);
  }

  // ==========================================================================
  // BLOCK 5: Profile, Live Badge Calculation & Theme Switcher
  // ==========================================================================
  refreshBadgeCounts(): void {
    this.workoutService.getAllWorkouts(0, 50, 'date,desc').subscribe({
      next: (response) => {
        const workouts: WorkoutResponse[] = response.data.content || [];
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const actionableCount = workouts.filter(w => {
          if (w.status === 'IN_PROGRESS') return true;
          if (w.status === 'PLANNED') {
            return new Date(w.date) < today;
          }
          return false;
        }).length;

        this.workoutAttentionBadge.set(actionableCount);
      },
      error: () => this.workoutAttentionBadge.set(0)
    });
  }

  loadFreshProfile(): void {
    this.userService.getProfile().subscribe({
      next: (response) => {
        this.currentUser.set(response.data);
        this.authService.syncProfile(response.data);
        this.isLoading.set(false);
      },
      error: () => this.logout()
    });
  }

  onRangeChange(range: string): void {
    this.selectedRange.set(range);
  }

  setTheme(dark: boolean): void {
    if (this.isDarkMode() === dark) return;

    const applyTheme = () => {
      this.isDarkMode.set(dark);
      if (dark) {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('theme', 'light');
      }
    };

    const doc = document as Document & { startViewTransition?: (cb: () => void) => void };
    if (doc.startViewTransition) {
      doc.startViewTransition(() => applyTheme());
    } else {
      applyTheme();
    }
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}