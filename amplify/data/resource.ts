import { a, defineData, type ClientSchema } from '@aws-amplify/backend'
import { agentKeys } from '../functions/agent-keys/resource'
import { awsMonitor } from '../functions/aws-monitor/resource'
import { calendarSync } from '../functions/calendar-sync/resource'
import { decision } from '../functions/decision/resource'
import { cleanup } from '../functions/cleanup/resource'
import { mcp } from '../functions/mcp/resource'
import { notify } from '../functions/notify/resource'
import { taskRepeat } from '../functions/task-repeat/resource'

const schema = a
  .schema({
    Task: a
      .model({
        title: a.string().required(),
        due: a.date(),
        dueTime: a.string(),
        remindBefore: a.integer(),
        remindAt: a.string(),
        done: a.boolean().required().default(false),
        doneAt: a.date(),
        note: a.string(),
        source: a.string(),
        description: a.string(),
        notes: a.string(),
        priority: a.enum(['low', 'normal', 'high']),
        category: a.string(),
        sortOrder: a.float(),
        repeat: a.string(),
        repeatFrom: a.enum(['due', 'done']),
        repeatOf: a.string(),
        nextId: a.string(),
        maintenanceId: a.string(),
        maintenanceArea: a.string(),
        maintenanceWho: a.string(),
        maintenanceTags: a.string().required().array(),
        maintenanceFrequency: a.string(),
        maintenanceArchived: a.boolean(),
        maintenanceError: a.string(),
        usualVendorId: a.string(),
        serviceBy: a.string(),
        serviceVendorId: a.string(),
        serviceCost: a.float(),
        serviceNotes: a.string(),
        bookingState: a.enum(['to_book', 'booked']),
        booker: a.enum(['brandon', 'agent']),
        bookingVendorId: a.string(),
        bookingBy: a.string(),
        bookingAt: a.datetime(),
        waitingSince: a.datetime(),
        waitingOn: a.string(),
        followUp: a.date(),
      })
      .authorization((allow) => [allow.authenticated()]),

    Summary: a
      .model({
        date: a.date().required(),
        source: a.string().required(),
        text: a.string().required(),
        kind: a.enum(['update']),
        completedAt: a.datetime(),
        links: a.ref('BriefLink').array(),
        snoozedUntil: a.datetime(),
        taskId: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    DecisionChoice: a.customType({
      id: a.string().required(),
      label: a.string().required(),
    }),

    // Separate read-only model so Summary mutations can never clear an agent question.
    Decision: a
      .model({
        requestKey: a.string().required(),
        requestDate: a.date(),
        source: a.string().required(),
        text: a.string().required(),
        choices: a.ref('DecisionChoice').required().array().required(),
        links: a.ref('BriefLink').array(),
        expiresAt: a.datetime().required(),
        choiceId: a.string(),
        answeredAt: a.datetime(),
        dismissedAt: a.datetime(),
        snoozedUntil: a.datetime(),
        revision: a.integer(),
      })
      .authorization((allow) => [allow.authenticated().to(['read'])]),

    DecisionState: a.customType({
      id: a.id().required(),
      createdAt: a.datetime().required(),
      revision: a.integer().required(),
      choiceId: a.string(),
      answeredAt: a.datetime(),
      dismissedAt: a.datetime(),
      snoozedUntil: a.datetime(),
      expired: a.boolean().required(),
    }),

    decisionStatus: a
      .query()
      .arguments({ id: a.id().required(), createdAt: a.datetime().required() })
      .returns(a.ref('DecisionState'))
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(decision)),

    respondToDecision: a
      .mutation()
      .arguments({
        id: a.id().required(),
        createdAt: a.datetime().required(),
        revision: a.integer().required(),
        action: a.string().required(),
        choiceId: a.string(),
        snoozedUntil: a.datetime(),
      })
      .returns(a.ref('DecisionState'))
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(decision)),

    Note: a
      .model({
        title: a.string(),
        text: a.string().required(),
        source: a.string(),
        taskId: a.string(),
        research: a.boolean(),
        findings: a.string(),
        researchSource: a.string(),
        researchedAt: a.datetime(),
        researchSeenAt: a.datetime(),
      })
      .authorization((allow) => [allow.authenticated()]),

    // Separate rows so a user's new question cannot overwrite an agent's concurrent answer.
    NoteFollowUp: a
      .model({
        noteId: a.id().required(),
        question: a.string().required(),
        answer: a.string(),
        answeredBy: a.string(),
        answeredAt: a.datetime(),
      })
      .authorization((allow) => [allow.authenticated()]),

    Order: a
      .model({
        item: a.string().required(),
        store: a.string(),
        status: a.enum(['ordered', 'shipped', 'out_for_delivery', 'delayed', 'arrived', 'returned', 'cancelled']),
        eta: a.date(),
        etaLatest: a.date(),
        carrier: a.string(),
        tracking: a.string(),
        trackingUrl: a.string(),
        orderNumber: a.string(),
        orderUrl: a.string(),
        notes: a.string(),
        source: a.string(),
        statusAt: a.datetime(),
        statusBy: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    HomeFact: a
      .model({
        label: a.string().required(),
        value: a.string().required(),
        area: a.string().required(),
        source: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    Vendor: a
      .model({
        name: a.string().required(),
        phone: a.string(),
        email: a.string(),
        services: a.string(),
        notes: a.string(),
        source: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    NetWorthAccount: a
      .model({
        name: a.string().required(),
        kind: a.string().required(),
        heldAt: a.string(),
        updateEvery: a.integer(),
        closedOn: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    NetWorthBalance: a
      .model({
        accountId: a.string().required(),
        date: a.string().required(),
        amount: a.float().required(),
        source: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    NetWorthHolding: a.customType({
      name: a.string().required(),
      symbol: a.string(),
      quantity: a.float(),
      price: a.float(),
      value: a.float(),
      costBasis: a.float(),
    }),

    NetWorthHoldings: a
      .model({
        accountId: a.string().required(),
        date: a.string().required(),
        total: a.float().required(),
        holdings: a.ref('NetWorthHolding').array(),
      })
      .secondaryIndexes((index) => [index('accountId').sortKeys(['date']).queryField('listNetWorthHoldingsByAccount')])
      .authorization((allow) => [allow.authenticated()]),

    FidelityLink: a
      .model({
        accountId: a.string(),
        ignored: a.boolean(),
        name: a.string().required(),
      })
      .authorization((allow) => [allow.authenticated()]),

    NetWorthSettings: a
      .model({
        startDate: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    BriefLink: a.customType({
      label: a.string().required(),
      url: a.string().required(),
    }),

    Event: a
      .model({
        calendar: a.string().required(),
        title: a.string().required(),
        location: a.string(),
        allDay: a.boolean().required(),
        startsAt: a.string().required(),
        endsAt: a.string().required(),
        link: a.string(),
        updated: a.string(),
        description: a.string(),
        meetingUrl: a.string(),
      })
      .authorization((allow) => [allow.authenticated().to(['read'])]),

    EventLink: a
      .model({
        seriesA: a.string().required(),
        seriesB: a.string().required(),
        same: a.boolean().required(),
      })
      .authorization((allow) => [allow.authenticated()]),

    CalendarSync: a
      .model({
        syncedAt: a.string().required(),
        error: a.string(),
        eventCount: a.integer().required(),
        failingSince: a.string(),
        alertedAt: a.string(),
      })
      .authorization((allow) => [allow.authenticated().to(['read'])]),

    PushDevice: a
      .model({
        kind: a.enum(['web', 'apple']),
        endpoint: a.string().required(),
        p256dh: a.string(),
        auth: a.string(),
        userAgent: a.string(),
        seenAt: a.datetime(),
      })
      .authorization((allow) => [allow.authenticated()]),

    NotificationSettings: a
      .model({
        briefEnabled: a.boolean().required(),
        briefTime: a.string().required(),
        remindersEnabled: a.boolean().required(),
        reminderMinutes: a.integer().required(),
        // Legacy rows before each flag existed have null: briefings defaults off, the others default on.
        briefingsEnabled: a.boolean(),
        ordersEnabled: a.boolean(),
        researchEnabled: a.boolean(),
        bookingsEnabled: a.boolean(),
        buildsEnabled: a.boolean(),
      })
      .authorization((allow) => [allow.authenticated()]),

    Briefing: a
      .model({
        title: a.string().required(),
        source: a.string().required(),
        publishedAt: a.datetime().required(),
        readAt: a.datetime(),
        replaceKey: a.string(),
        category: a.string(),
      })
      .authorization((allow) => [allow.authenticated()]),

    BriefingBody: a
      .model({
        html: a.string().required(),
      })
      .authorization((allow) => [allow.authenticated().to(['read', 'delete'])]),

    AgentKey: a.customType({
      id: a.string().required(),
      agent: a.string().required(),
      createdAt: a.string(),
      lastUsedAt: a.string(),
      revokedAt: a.string(),
      scopes: a.string().array(),
      expiresAt: a.string(),
    }),

    NewAgentKey: a.customType({
      id: a.string().required(),
      agent: a.string().required(),
      createdAt: a.string(),
      key: a.string().required(),
      scopes: a.string().array(),
      expiresAt: a.string(),
    }),

    createAgentKey: a
      .mutation()
      .arguments({ agent: a.string().required(), scopes: a.string().array() })
      .returns(a.ref('NewAgentKey'))
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(agentKeys)),

    listAgentKeys: a
      .query()
      .returns(a.ref('AgentKey').array())
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(agentKeys)),

    revokeAgentKey: a
      .mutation()
      .arguments({ id: a.string().required() })
      .returns(a.ref('AgentKey'))
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(agentKeys)),

    deleteRevokedAgentKeys: a
      .mutation()
      .returns(a.integer())
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(agentKeys)),

    syncCalendars: a
      .mutation()
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(calendarSync).async()),

    Ec2Instance: a
      .model({
        region: a.string().required(),
        name: a.string(),
        instanceType: a.string(),
        state: a.string().required(),
        systemStatus: a.string(),
        instanceStatus: a.string(),
        publicIp: a.string(),
        privateIp: a.string(),
        launchedAt: a.string(),
        platform: a.string(),
        zone: a.string(),
        controllable: a.boolean(),
        elasticIp: a.boolean(),
        autoScalingGroup: a.string(),
        lastAction: a.string(),
        lastActionAt: a.string(),
      })
      .authorization((allow) => [allow.authenticated().to(['read'])]),

    AmplifyApp: a
      .model({
        region: a.string().required(),
        name: a.string().required(),
        repository: a.string(),
        defaultDomain: a.string(),
        productionBranch: a.string(),
        jobs: a.string(),
        branches: a.string(),
      })
      .authorization((allow) => [allow.authenticated().to(['read'])]),

    AwsCost: a
      .model({
        syncedAt: a.string(),
        error: a.string(),
        asOf: a.string(),
        currency: a.string(),
        days: a.string(),
        projects: a.string(),
        monthForecast: a.float(),
      })
      .authorization((allow) => [allow.authenticated().to(['read'])]),

    AwsCheck: a.customType({
      checkedAt: a.string().required(),
      error: a.string(),
      appsError: a.string(),
      costs: a.string(),
      costError: a.string(),
    }),

    checkAws: a
      .mutation()
      .arguments({ costs: a.boolean() })
      .returns(a.ref('AwsCheck'))
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(awsMonitor)),

    Ec2ActionResult: a.customType({
      state: a.string(),
      error: a.string(),
    }),

    controlEc2: a
      .mutation()
      .arguments({ instanceId: a.string().required(), region: a.string().required(), action: a.string().required() })
      .returns(a.ref('Ec2ActionResult'))
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(awsMonitor)),

    NotificationLog: a
      .model({
        sentAt: a.string().required(),
      })
      .authorization((allow) => [allow.authenticated().to(['read'])]),
  })
  .authorization((allow) => [
    allow.resource(taskRepeat).to(['query', 'mutate']),
    allow.resource(mcp).to(['query', 'mutate']),
    allow.resource(calendarSync).to(['query', 'mutate']),
    allow.resource(notify).to(['query', 'mutate']),
    allow.resource(cleanup).to(['query', 'mutate']),
    allow.resource(awsMonitor).to(['query', 'mutate']),
  ])

export type Schema = ClientSchema<typeof schema>

export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: 'userPool' },
})
