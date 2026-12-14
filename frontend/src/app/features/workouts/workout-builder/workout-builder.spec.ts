import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkoutBuilderComponent } from './workout-builder.component';

describe('WorkoutBuilder', () => {
  let component: WorkoutBuilderComponent;
  let fixture: ComponentFixture<WorkoutBuilderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkoutBuilderComponent],
      providers: [provideRouter([{ path: '**', children: [] }])],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkoutBuilderComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('defaults to a blank workout', () => {
    expect(component.startMode()).toBe('empty');
    expect(component.exercises().length).toBe(1);
  });

  it('never drops sets below one when stepper decrements', () => {
    const uid = component.exercises()[0].uid;
    component.adjustExerciseNumber(uid, 'sets', -1);
    component.adjustExerciseNumber(uid, 'sets', -1);
    component.adjustExerciseNumber(uid, 'sets', -1);
    expect(component.exercises()[0].sets).toBe(1);
  });

  it('allows removing the last exercise to reach the empty state', () => {
    const uid = component.exercises()[0].uid;
    component.removeExercise(uid);
    expect(component.exercises().length).toBe(0);
  });
});
