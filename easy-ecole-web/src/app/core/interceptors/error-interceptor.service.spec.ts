import { HttpErrorResponse, HttpRequest } from '@angular/common/http';
import { throwError } from 'rxjs';
import { ErrorInterceptorService } from './error-interceptor.service';

describe('ErrorInterceptorService', () => {
  it('re-emits the original HTTP error to local handlers', done => {
    const originalError = new HttpErrorResponse({
      status: 400,
      error: { message: 'Sélectionnez un site actif pour accéder à l’infirmerie' }
    });
    const service = new ErrorInterceptorService(
      { url: '/sante/infirmier', navigate: jasmine.createSpy('navigate') } as any,
      { get: () => null, remove: jasmine.createSpy('remove') } as any,
      { showError: jasmine.createSpy('showError') } as any
    );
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
