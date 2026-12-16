import { Injectable, OnDestroy } from '@angular/core';
import io from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { environment } from 'src/environments/environment';
import { Observable, Subject } from 'rxjs';
import { PointageSituationFinanciere } from 'src/app/shared/models/PointageSituationFinanciere.model';

export interface TerminalAttendanceEvent {
  utilisateurId: number;
  nom: string;
  prenoms: string;
  role: string;
  employeeNoString: string;
  matricule?: string | null;
  date: string;
  time: string;
  mode: 'arrivee' | 'depart' | 'passage' | 'refuse';
  etablissementId: number;
  motifRefus?: string | null;
  avertissementPaiement?: string | null;
  avertissementRetard?: string | null;
  enseignantNonProgramme?: boolean;
  situationFinanciere?: PointageSituationFinanciere | null;
  messagePointage?: string | null;
  diffusionId?: number | null;
  erreurDiffusion?: string | null;
  heureArrivee?: string | null;
  heureDepart?: string | null;
  seancePointage?: {
    action: 'debut' | 'fin';
    seanceId: number;
    cours: string;
    heureDebutPrevue: string;
    heureFinPrevue: string;
    heureDebutReelle: string;
    heureDebutEffective?: string | null;
    heureFinReelle: string | null;
    heureReelle: string;
    confirmationToken?: string;
    motifDepart?: string | null;
  };
  photo?: string;
  photoType?: 'apprenant' | 'enseignant' | 'profile' | 'legacy-apprenant';
}

@Injectable({
  providedIn: 'root'
})
export class SocketService implements OnDestroy {
  private socket: Socket | null = null;
  private newMessageSubject = new Subject<any>();
  private typingSubject = new Subject<any>();
  private messagesSeenSubject = new Subject<any>();
  private presenceSubject = new Subject<any>();
  private messageDeletedSubject = new Subject<any>();
  private messageEditedSubject = new Subject<any>();
  private memberAddedSubject = new Subject<any>();
  private memberRemovedSubject = new Subject<any>();
  private memberRoleChangedSubject = new Subject<any>();
  private callSignalSubject = new Subject<any>();
  private callStateSubject = new Subject<any>();
  private terminalAttendanceSubject = new Subject<TerminalAttendanceEvent>();
  private reconnectSubject = new Subject<void>();
  estConnecte: boolean = false;

  /** Observable émis à chaque reconnexion du socket (utile pour ré-intégrer les rooms) */
  onReconnect(): Observable<void> {
    return this.reconnectSubject.asObservable();
  }

  connect(): void {
    if (this.socket?.connected) {
      return;
    }
    const token = localStorage.getItem('_token') || localStorage.getItem('token');
    // Socket.IO est monté à la racine du serveur, pas sous /api/v1.
    // Utiliser API_URL revient à viser le namespace "/api/v1", qui n'existe
    // pas : le client ne rejoint alors aucun salon temps réel.
    this.socket = io(environment.API_BASE_URL.replace(/\/$/, ""), {
      auth: { token }
    });
    this.socket.on('new:message', (message: any) => {
      this.newMessageSubject.next(message);
    });
    this.socket.on('typing', (data: any) => {
      this.typingSubject.next(data);
    });
    this.socket.on('presence', (data: any) => {
      this.presenceSubject.next(data);
    });
    this.socket.on('message:deleted', (data: any) => {
      this.messageDeletedSubject.next(data);
    });
    this.socket.on('message:edited', (data: any) => {
      this.messageEditedSubject.next(data);
    });
    this.socket.on('messages:seen', (data: any) => {
      this.messagesSeenSubject.next(data);
    });
    this.socket.on('member:added', (data: any) => {
      this.memberAddedSubject.next(data);
    });
    this.socket.on('member:removed', (data: any) => {
      this.memberRemovedSubject.next(data);
    });
    this.socket.on('member:roleChanged', (data: any) => {
      this.memberRoleChangedSubject.next(data);
    });
    this.socket.on('call:signal', (data: any) => {
      this.callSignalSubject.next(data);
    });
    this.socket.on('call:state', (data: any) => {
      this.callStateSubject.next(data);
    });
    this.socket.on('pointage:terminal', (data: TerminalAttendanceEvent) => {
      this.terminalAttendanceSubject.next(data);
    });
    this.socket.on('connect', () => {
      this.estConnecte = true;
      this.reconnectSubject.next();
    });
    this.socket.on('disconnect', () => {
      this.estConnecte = false;
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.estConnecte = false;
  }

  joinSalon(salonId: number): void {
    this.socket?.emit('join:salon', salonId);
  }

  leaveSalon(salonId: number): void {
    this.socket?.emit('leave:salon', salonId);
  }

  sendMessage(salonId: number, message: string, utilisateurId: number, tempId?: number): void {
    this.socket?.emit('send:message', { salonId, message, utilisateurId, _tempId: tempId });
  }

  sendMediaMessage(salonId: number, message: string, utilisateurId: number, typeMessage: string, pieceJointe: string | null, tempId?: number): void {
    this.socket?.emit('send:message', { salonId, message, utilisateurId, typeMessage, pieceJointe, _tempId: tempId });
  }

  notifyTyping(salonId: number, utilisateurId: number): void {
    this.socket?.emit('typing', { salonId, utilisateurId });
  }

  notifyOnline(utilisateurId: number): void {
    this.socket?.emit('user:online', { utilisateurId });
  }

  notifyOffline(utilisateurId: number): void {
    this.socket?.emit('user:offline', { utilisateurId });
  }

  markAsSeen(salonId: number, messageIds: number[], utilisateurId: number): void {
    this.socket?.emit('message:seen', { salonId, messageIds, utilisateurId });
  }

  deleteMessage(salonId: number, messageId: number): void {
    this.socket?.emit('message:delete', { salonId, messageId });
  }

  editMessage(salonId: number, messageId: number, newMessage: string): void {
    this.socket?.emit('message:edit', { salonId, messageId, newMessage });
  }

  addMember(salonId: number, utilisateurId: number, addedBy: number): void {
    this.socket?.emit('member:add', { salonId, utilisateurId, addedBy });
  }

  removeMember(salonId: number, utilisateurId: number): void {
    this.socket?.emit('member:remove', { salonId, utilisateurId });
  }

  changeMemberRole(salonId: number, utilisateurId: number, role: string): void {
    this.socket?.emit('member:role', { salonId, utilisateurId, role });
  }

  joinVideoCall(salonId: number, utilisateurId: number): void {
    this.socket?.emit('call:join', { salonId, utilisateurId });
  }

  leaveVideoCall(salonId: number, utilisateurId: number): void {
    this.socket?.emit('call:leave', { salonId, utilisateurId });
  }

  sendCallSignal(payload: any): void {
    this.socket?.emit('call:signal', payload);
  }

  onNewMessage(): Observable<any> {
    return this.newMessageSubject.asObservable();
  }

  onTyping(): Observable<any> {
    return this.typingSubject.asObservable();
  }

  onPresenceChange(): Observable<any> {
    return this.presenceSubject.asObservable();
  }

  onMessagesSeen(): Observable<any> {
    return this.messagesSeenSubject.asObservable();
  }

  onMessageDeleted(): Observable<any> {
    return this.messageDeletedSubject.asObservable();
  }

  onMessageEdited(): Observable<any> {
    return this.messageEditedSubject.asObservable();
  }

  onMemberAdded(): Observable<any> {
    return this.memberAddedSubject.asObservable();
  }

  onMemberRemoved(): Observable<any> {
    return this.memberRemovedSubject.asObservable();
  }

  onMemberRoleChanged(): Observable<any> {
    return this.memberRoleChangedSubject.asObservable();
  }

  onCallSignal(): Observable<any> {
    return this.callSignalSubject.asObservable();
  }

  onCallState(): Observable<any> {
    return this.callStateSubject.asObservable();
  }

  onTerminalAttendance(): Observable<TerminalAttendanceEvent> {
    return this.terminalAttendanceSubject.asObservable();
  }

  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}
