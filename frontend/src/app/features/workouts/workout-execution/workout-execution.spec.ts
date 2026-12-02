import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkoutExecutionComponent } from './workout-execution.component';

describe('WorkoutExecution', () => {
  let component: WorkoutExecutionComponent;
  let fixture: ComponentFixture<WorkoutExecutionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkoutExecutionComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkoutExecutionComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
