import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { Page } from '../models/page.model';
import { ProgramResponse, ProgramRequest, WorkoutGenerationRequest } from '../models/program.model';

@Injectable({
    providedIn: 'root'
})
export class ProgramService {
    private readonly http = inject(HttpClient);
    private readonly apiUrl = `${environment.apiUrl}/programs`;

    // GET /api/v1/programs
    getAllPrograms(page: number = 0, size: number = 9, sort: string = 'name,asc'): Observable<ApiResponse<Page<ProgramResponse>>> {
        return this.http.get<ApiResponse<Page<ProgramResponse>>>(this.apiUrl, {
            params: this.buildPageParams(page, size, sort)
        });
    }

    // GET /api/v1/programs/templates
    getTemplates(page: number = 0, size: number = 9, sort: string = 'name,asc'): Observable<ApiResponse<Page<ProgramResponse>>> {
        return this.http.get<ApiResponse<Page<ProgramResponse>>>(`${this.apiUrl}/templates`, {
            params: this.buildPageParams(page, size, sort)
        });
    }

    // GET /api/v1/programs/{id}
    getProgramById(id: string): Observable<ApiResponse<ProgramResponse>> {
        return this.http.get<ApiResponse<ProgramResponse>>(`${this.apiUrl}/${id}`);
    }

    // POST /api/v1/programs
    createProgram(request: ProgramRequest): Observable<ApiResponse<ProgramResponse>> {
        return this.http.post<ApiResponse<ProgramResponse>>(this.apiUrl, request);
    }

    // PUT /api/v1/programs/{id}
    updateProgram(id: string, request: ProgramRequest): Observable<ApiResponse<ProgramResponse>> {
        return this.http.put<ApiResponse<ProgramResponse>>(`${this.apiUrl}/${id}`, request);
    }

    // DELETE /api/v1/programs/{id}
    deleteProgram(id: string): Observable<ApiResponse<void>> {
        return this.http.delete<ApiResponse<void>>(`${this.apiUrl}/${id}`);
    }

    // POST /api/v1/programs/{id}/clone
    cloneTemplate(id: string): Observable<ApiResponse<ProgramResponse>> {
        return this.http.post<ApiResponse<ProgramResponse>>(`${this.apiUrl}/${id}/clone`, {});
    }

    // POST /api/v1/programs/{id}/generate
    generateWorkouts(id: string, request: WorkoutGenerationRequest): Observable<ApiResponse<void>> {
        return this.http.post<ApiResponse<void>>(`${this.apiUrl}/${id}/generate`, request);
    }

    private buildPageParams(page: number, size: number, sort: string): HttpParams {
        return new HttpParams()
            .set('page', page.toString())
            .set('size', size.toString())
            .set('sort', sort);
    }
}
