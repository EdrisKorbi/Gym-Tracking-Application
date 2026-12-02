import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WorkoutBuilderComponent } from './workout-builder.component';

describe('WorkoutBuilder', () => {
  let component: WorkoutBuilderComponent;
  let fixture: ComponentFixture<WorkoutBuilderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkoutBuilderComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkoutBuilderComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
