/PROG  PG08
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Synthetic";
PROG_SIZE	= 0;
CREATE		= DATE 26-01-01  TIME 00:00:00;
MODIFIED	= DATE 26-01-01  TIME 00:00:00;
FILE_NAME	= ;
VERSION		= 0;
LINE_COUNT	= 10;
MEMORY_SIZE	= 0;
PROTECT		= READ_WRITE;
TCD:  STACK_SIZE	= 0,
      TASK_PRIORITY	= 50,
      TIME_SLICE	= 0,
      BUSY_LAMP_OFF	= 0,
      ABORT_REQUEST	= 0,
      PAUSE_REQUEST	= 0;
DEFAULT_GROUP	= 1,*,*,*,*;
CONTROL_CODE	= 00000000 00000000;
/MN
   1:  ! Synthetic V8.30-style listing ;
   2:  --eg:Extended comment line ;
   3:  IF DO[101:OFF:SAMPLE FLAG]=ON,JMP LBL[10] ;
   4:  DO[102:ON :SAMPLE OUT]=ON ;
   5:  WAIT DI[103:OFF:SAMPLE IN]=ON    ;
   6:J P[1] 20% CNT100    ;
   7:L P[2] 200mm/sec FINE    ;
   8:  LBL[10] ;
   9:  DO[102:ON :SAMPLE OUT]=OFF ;
  10:  GO TO HOME POS    ;
/POS
P[1]{
   GP1:
	UF : 1, UT : 1,		CONFIG : 'N U T, 0, 0, 0',
	X =   100.000  mm,	Y =     0.000  mm,	Z =   200.000  mm,
	W =   180.000 deg,	P =     0.000 deg,	R =     0.000 deg
};
P[2]{
   GP1:
	UF : F, UT : F,
	X =  ********  mm,	Y =  ********  mm,	Z =  ********  mm,
	W =  ******** deg,	P =  ******** deg,	R =  ******** deg
};
/END
