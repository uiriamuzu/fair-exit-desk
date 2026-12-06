/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/demo_pool.json`.
 */
export type DemoPool = {
  "address": "5jEiy6jiQ46J58xA1JM3sE5JrAEKfgpugjMJNTEoHSK6",
  "metadata": {
    "name": "demoPool",
    "version": "0.1.0",
    "spec": "0.1.0"
  },
  "instructions": [
    {
      "name": "callGuard",
      "discriminator": [
        54,
        81,
        226,
        161,
        40,
        69,
        23,
        93
      ],
      "accounts": [
        {
          "name": "depthProgram"
        },
        {
          "name": "config"
        },
        {
          "name": "feed"
        }
      ],
      "args": [
        {
          "name": "mint",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "claimTestQuote",
      "docs": [
        "A test mint opts in by assigning mint authority to its faucet PDA."
      ],
      "discriminator": [
        168,
        53,
        14,
        104,
        71,
        39,
        50,
        28
      ],
      "accounts": [
        {
          "name": "judge",
          "writable": true,
          "signer": true
        },
        {
          "name": "mint",
          "writable": true
        },
        {
          "name": "faucet"
        },
        {
          "name": "receipt",
          "writable": true
        },
        {
          "name": "destination",
          "writable": true
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "systemProgram"
        }
      ],
      "args": []
    },
    {
      "name": "createPool",
      "discriminator": [
        233,
        146,
        209,
        142,
        207,
        104,
        64,
        188
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "mint"
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "pool",
          "writable": true
        },
        {
          "name": "baseVault",
          "writable": true
        },
        {
          "name": "quoteVault",
          "writable": true
        },
        {
          "name": "baseSource",
          "writable": true
        },
        {
          "name": "quoteSource",
          "writable": true
        },
        {
          "name": "tokenProgram"
        },
        {
          "name": "systemProgram"
        }
      ],
      "args": [
        {
          "name": "base",
          "type": "u64"
        },
        {
          "name": "quote",
          "type": "u64"
        }
      ]
    },
    {
      "name": "swap",
      "discriminator": [
        248,
        198,
        158,
        145,
        225,
        117,
        135,
        200
      ],
      "accounts": [
        {
          "name": "user",
          "signer": true
        },
        {
          "name": "pool",
          "writable": true
        },
        {
          "name": "baseVault",
          "writable": true
        },
        {
          "name": "quoteVault",
          "writable": true
        },
        {
          "name": "userBase",
          "writable": true
        },
        {
          "name": "userQuote",
          "writable": true
        },
        {
          "name": "tokenProgram"
        }
      ],
      "args": [
        {
          "name": "baseIn",
          "type": "bool"
        },
        {
          "name": "amount",
          "type": "u64"
        },
        {
          "name": "minOut",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "claimReceipt",
      "discriminator": [
        223,
        233,
        11,
        229,
        124,
        165,
        207,
        28
      ]
    },
    {
      "name": "config",
      "discriminator": [
        155,
        12,
        170,
        224,
        30,
        250,
        204,
        130
      ]
    },
    {
      "name": "demoPool",
      "discriminator": [
        80,
        236,
        151,
        93,
        30,
        124,
        214,
        109
      ]
    },
    {
      "name": "tokenFeed",
      "discriminator": [
        73,
        230,
        59,
        62,
        217,
        210,
        9,
        75
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "invalidAmount",
      "msg": "Invalid amount or minimum output"
    }
  ],
  "types": [
    {
      "name": "claimReceipt",
      "type": {
        "kind": "struct",
        "fields": []
      }
    },
    {
      "name": "config",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "keeper",
            "type": "pubkey"
          },
          {
            "name": "maxStalenessSlots",
            "type": "u64"
          },
          {
            "name": "ruleVersion",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "demoPool",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "quoteMint",
            "type": "pubkey"
          },
          {
            "name": "base",
            "type": "u64"
          },
          {
            "name": "quote",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "tokenFeed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "quoteMint",
            "type": "pubkey"
          },
          {
            "name": "pools",
            "type": {
              "array": [
                "pubkey",
                4
              ]
            }
          },
          {
            "name": "poolKinds",
            "type": {
              "array": [
                "u8",
                4
              ]
            }
          },
          {
            "name": "poolCount",
            "type": "u8"
          },
          {
            "name": "refSpotQ64",
            "type": "u128"
          },
          {
            "name": "bandBps",
            "type": "u16"
          },
          {
            "name": "depthTokens",
            "type": {
              "array": [
                "u64",
                3
              ]
            }
          },
          {
            "name": "health",
            "type": "u8"
          },
          {
            "name": "updatedSlot",
            "type": "u64"
          },
          {
            "name": "inputsHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "ruleVersion",
            "type": "u16"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};
