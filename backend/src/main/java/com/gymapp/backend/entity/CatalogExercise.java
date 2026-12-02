package com.gymapp.backend.entity;

import jakarta.persistence.*;
import java.util.UUID;

// ==========================================================================
// BLOCK 1: Entity Declaration & Table Binding
// ==========================================================================
@Entity
@Table(name = "exercise_catalog")
public class CatalogExercise {

    // ==========================================================================
    // BLOCK 2: Column Mappings
    // ==========================================================================
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 100)
    private String name;

    @Column(name = "muscle_group", nullable = false, length = 50)
    private String muscleGroup;

    @Column(nullable = false, length = 50)
    private String equipment;

    @Column(name = "default_sets", nullable = false)
    private Integer defaultSets = 3;

    @Column(name = "default_reps", nullable = false)
    private Integer defaultReps = 10;

    // ==========================================================================
    // BLOCK 3: Constructors
    // ==========================================================================
    public CatalogExercise() {}

    public CatalogExercise(String name, String muscleGroup, String equipment, Integer defaultSets, Integer defaultReps) {
        this.name = name;
        this.muscleGroup = muscleGroup;
        this.equipment = equipment;
        this.defaultSets = defaultSets;
        this.defaultReps = defaultReps;
    }

    // ==========================================================================
    // BLOCK 4: Getters and Setters
    // ==========================================================================
    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getMuscleGroup() { return muscleGroup; }
    public void setMuscleGroup(String muscleGroup) { this.muscleGroup = muscleGroup; }

    public String getEquipment() { return equipment; }
    public void setEquipment(String equipment) { this.equipment = equipment; }

    public Integer getDefaultSets() { return defaultSets; }
    public void setDefaultSets(Integer defaultSets) { this.defaultSets = defaultSets; }

    public Integer getDefaultReps() { return defaultReps; }
    public void setDefaultReps(Integer defaultReps) { this.defaultReps = defaultReps; }
}