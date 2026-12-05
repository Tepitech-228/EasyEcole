import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpRequest } from '@angular/common/http';
import { throwError } from 'rxjs';

import { ProgressInterceptorService } from './progress-interceptor.service';

describe('ProgressInterceptorService', () => {
  let service: ProgressInterceptorService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ProgressInterceptorService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('re-emits the original HTTP error to local handlers', done => {
    const originalError = new HttpErrorResponse({
      status: 400,
      error: { message: 'Sélectionnez un site actif pour accéder à l’infirmerie' }
    });
    const request = new HttpRequest('GET', '/api/v1/sante/annees-academiques');
    const handler = { handle: () => throwError(originalError) };

    service.intercept(request, handler).subscribe({
      error: error => {
        expect(error).toBe(originalError);
        done();
      }
    });
  });
});
