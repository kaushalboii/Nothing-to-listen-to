import { beforeEach, describe, expect, it, vi } from 'vitest'
import { JamSessionService } from './jam-session'

describe('JamSessionService', () => {
  let service: JamSessionService

  beforeEach(() => {
    service = new JamSessionService()
  })

  it('generates a valid 4-character room code prefixed with NTLT-', () => {
    const code = JamSessionService.generateRoomCode()
    expect(code).toMatch(/^NTLT-[A-Z0-9]{4}$/)
  })

  it('generates unique room codes', () => {
    const code1 = JamSessionService.generateRoomCode()
    const code2 = JamSessionService.generateRoomCode()
    expect(code1).not.toBe(code2)
  })

  it('normalizes room codes without prefix', () => {
    expect(JamSessionService.cleanRoomCode('7a9b')).toBe('NTLT-7A9B')
    expect(JamSessionService.cleanRoomCode('8k42')).toBe('NTLT-8K42')
  })

  it('normalizes room codes already containing prefix', () => {
    expect(JamSessionService.cleanRoomCode('ntlt-7a9b')).toBe('NTLT-7A9B')
    expect(JamSessionService.cleanRoomCode('NTLT-7A9B')).toBe('NTLT-7A9B')
  })

  it('cleans unexpected characters and whitespace from room codes', () => {
    expect(JamSessionService.cleanRoomCode('  ntlt - 7a 9b  ')).toBe(
      'NTLT-7A9B',
    )
    expect(JamSessionService.cleanRoomCode('7#a$9@b')).toBe('NTLT-7A9B')
  })

  it('handles status change callbacks correctly', () => {
    const statusFn = vi.fn()
    service.setCallbacks({ onStatusChange: statusFn })

    service.emitStatus('Custom Error')
    expect(statusFn).toHaveBeenCalledWith(
      expect.objectContaining({
        isConnected: false,
        error: 'Custom Error',
      }),
    )
  })

  it('cleans up and resets all session state upon cleanup()', () => {
    const statusFn = vi.fn()
    service.setCallbacks({ onStatusChange: statusFn })

    service.cleanup()
    expect(service.isConnected()).toBe(false)
    expect(service.getRole()).toBeNull()
    expect(service.getRoomCode()).toBeNull()
    expect(statusFn).toHaveBeenCalledWith(
      expect.objectContaining({
        isConnected: false,
        role: null,
        roomCode: null,
      }),
    )
    expect(service.getLatency()).toBe(40)
    expect(service.getClockOffset()).toBe(0)
  })

  it('calculates latency and clock offset from PONG message', () => {
    expect(service.getLatency()).toBe(40)
    expect(service.getClockOffset()).toBe(0)

    const now = Date.now()
    const origSentAt = now - 100 // 100ms RTT -> ~50ms one-way latency
    const recvAt = now - 40 // remote timestamp

    // Simulate incoming PONG message
    ;(service as any).handleIncomingMessage({
      type: 'PONG',
      senderId: 'remote-peer',
      origSentAt,
      recvAt,
    })

    expect(service.getLatency()).toBeGreaterThanOrEqual(45)
    expect(service.getLatency()).toBeLessThanOrEqual(55)
    expect(service.getClockOffset()).toBeDefined()
  })

  it('supports multi-user group sessions with 4+ listeners', () => {
    // Host creates room
    ;(service as any).role = 'host'
    ;(service as any).roomCode = 'NTLT-TEST'
    ;(service as any).activeGuests = new Map()

    expect(service.getParticipantCount()).toBe(1)
    expect(service.isConnected()).toBe(false)

    // Guest 1 joins
    ;(service as any).handleIncomingMessage({
      type: 'HELLO',
      senderId: 'guest-1',
      role: 'guest',
      sentAt: Date.now(),
    })
    expect(service.getParticipantCount()).toBe(2)
    expect(service.isConnected()).toBe(true)

    // Guest 2 joins
    ;(service as any).handleIncomingMessage({
      type: 'HELLO',
      senderId: 'guest-2',
      role: 'guest',
      sentAt: Date.now(),
    })
    expect(service.getParticipantCount()).toBe(3)

    // Guest 3 joins
    ;(service as any).handleIncomingMessage({
      type: 'HELLO',
      senderId: 'guest-3',
      role: 'guest',
      sentAt: Date.now(),
    })
    expect(service.getParticipantCount()).toBe(4)

    // Guest 4 joins (5 total listeners including host)
    ;(service as any).handleIncomingMessage({
      type: 'HELLO',
      senderId: 'guest-4',
      role: 'guest',
      sentAt: Date.now(),
    })
    expect(service.getParticipantCount()).toBe(5)

    // Guest 2 leaves
    ;(service as any).handleIncomingMessage({
      type: 'LEAVE',
      senderId: 'guest-2',
      sentAt: Date.now(),
    })
    expect(service.getParticipantCount()).toBe(4)
  })

  it('updates participant count on guest when receiving PARTICIPANTS message', () => {
    ;(service as any).role = 'guest'
    ;(service as any).roomCode = 'NTLT-TEST'
    ;(service as any).partnerConnected = true

    ;(service as any).handleIncomingMessage({
      type: 'PARTICIPANTS',
      senderId: 'host-1',
      count: 6,
      sentAt: Date.now(),
    })

    expect(service.getParticipantCount()).toBe(6)
  })

  it('respects Collaborative DJ Mode permissions', () => {
    const playFn = vi.fn()
    const pauseFn = vi.fn()
    service.setCallbacks({
      onRemotePlay: playFn,
      onRemotePause: pauseFn,
    })

    ;(service as any).role = 'host'
    ;(service as any).roomCode = 'NTLT-TEST'
    ;(service as any).activeGuests = new Map([['guest-1', Date.now()]])

    // Case 1: DJ mode is OFF (default) -> Host ignores guest play/pause
    expect(service.getAllowGuestControl()).toBe(false)
    ;(service as any).handleIncomingMessage({
      type: 'PLAY',
      senderId: 'guest-1',
      currentTime: 10,
      sentAt: Date.now(),
    })
    expect(playFn).not.toHaveBeenCalled()

    ;(service as any).handleIncomingMessage({
      type: 'PAUSE',
      senderId: 'guest-1',
      currentTime: 10,
      sentAt: Date.now(),
    })
    expect(pauseFn).not.toHaveBeenCalled()

    // Case 2: Host enables DJ mode -> Host processes guest play/pause
    service.setAllowGuestControl(true)
    expect(service.getAllowGuestControl()).toBe(true)

    ;(service as any).handleIncomingMessage({
      type: 'PLAY',
      senderId: 'guest-1',
      currentTime: 15,
      sentAt: Date.now(),
    })
    expect(playFn).toHaveBeenCalledWith(15, expect.any(Number))

    ;(service as any).handleIncomingMessage({
      type: 'PAUSE',
      senderId: 'guest-1',
      currentTime: 20,
      sentAt: Date.now(),
    })
    expect(pauseFn).toHaveBeenCalledWith(20)

    // Case 3: Host disables DJ mode -> Host ignores guest commands again
    service.setAllowGuestControl(false)
    expect(service.getAllowGuestControl()).toBe(false)

    playFn.mockClear()
    pauseFn.mockClear()

    ;(service as any).handleIncomingMessage({
      type: 'PLAY',
      senderId: 'guest-1',
      currentTime: 25,
      sentAt: Date.now(),
    })
    expect(playFn).not.toHaveBeenCalled()
  })

  it('promotes the present listener to Host with Collaborator permissions when the host leaves', () => {
    const sendSpy = vi.spyOn(service, 'send').mockImplementation(() => {})
    const permSpy = vi.fn()
    service.setCallbacks({ onPermissionsChange: permSpy })

    ;(service as any).role = 'guest'
    ;(service as any).clientId = 'guest-1'
    ;(service as any).roomCode = 'NTLT-KEEP'
    ;(service as any).partnerConnected = true
    ;(service as any).hostId = 'host-1'

    // Receive WELCOME from original host showing guest-1 is first in roster
    ;(service as any).handleIncomingMessage({
      type: 'WELCOME',
      senderId: 'host-1',
      hostId: 'host-1',
      guestIds: ['guest-1', 'guest-2'],
      allowGuestControl: false,
      participantCount: 3,
      sentAt: Date.now(),
    })

    expect(service.getRole()).toBe('guest')

    // Original host leaves (close / disconnect)
    ;(service as any).handleIncomingMessage({
      type: 'LEAVE',
      senderId: 'host-1',
      role: 'host',
      sentAt: Date.now(),
    })

    expect(service.getRole()).toBe('host')
    expect(service.getRoomCode()).toBe('NTLT-KEEP')
    expect(service.getAllowGuestControl()).toBe(true)
    expect(service.getParticipantCount()).toBe(2)
    expect(permSpy).toHaveBeenCalledWith(true)
    expect(sendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'HOST_CHANGED',
        newHostId: 'guest-1',
        allowGuestControl: true,
      }),
    )

    // Original host opens same room link again and sends HELLO -> joins as collaborator
    ;(service as any).handleIncomingMessage({
      type: 'HELLO',
      senderId: 'returning-original-host',
      role: 'guest',
      sentAt: Date.now(),
    })

    expect(service.getParticipantCount()).toBe(3)
    expect(sendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'WELCOME',
        hostId: 'guest-1',
        allowGuestControl: true,
      }),
    )

    sendSpy.mockRestore()
  })

  it('keeps secondary guests as collaborators when an earlier guest becomes Host', () => {
    const sendSpy = vi.spyOn(service, 'send').mockImplementation(() => {})

    ;(service as any).role = 'guest'
    ;(service as any).clientId = 'guest-2'
    ;(service as any).roomCode = 'NTLT-KEEP'
    ;(service as any).partnerConnected = true

    ;(service as any).handleIncomingMessage({
      type: 'WELCOME',
      senderId: 'host-1',
      hostId: 'host-1',
      guestIds: ['guest-1', 'guest-2'],
      allowGuestControl: false,
      participantCount: 3,
      sentAt: Date.now(),
    })

    ;(service as any).handleIncomingMessage({
      type: 'LEAVE',
      senderId: 'host-1',
      role: 'host',
      sentAt: Date.now(),
    })

    expect(service.getRole()).toBe('guest')
    expect((service as any).hostId).toBe('guest-1')

    ;(service as any).handleIncomingMessage({
      type: 'HOST_CHANGED',
      senderId: 'guest-1',
      newHostId: 'guest-1',
      guestIds: ['guest-2'],
      allowGuestControl: true,
      sentAt: Date.now(),
    })

    expect(service.getRole()).toBe('guest')
    expect(service.getAllowGuestControl()).toBe(true)
    expect(sendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'HELLO',
        senderId: 'guest-2',
        role: 'guest',
        resume: true,
      }),
    )

    sendSpy.mockRestore()
  })
})
